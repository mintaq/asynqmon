package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/hibiken/asynq"
	"github.com/redis/go-redis/v9"
)

// Task IDs carry the behaviour the seed worker gives a task. Any other ID,
// including the random IDs of bulk pending tasks, blocks until shutdown.
const (
	prefixRetry     = "retry"
	prefixArchived  = "archived"
	prefixCompleted = "completed"
)

// workerQueues maps the queues the seed worker processes to their asynq
// priority. Every other queue only holds tasks in states that need no worker.
var workerQueues = map[string]int{"default": 3, "critical": 1}

type sceneConfig struct {
	Redis asynq.RedisClientOpt
	// Logf, if set, receives progress messages.
	Logf func(format string, args ...interface{})
}

// scene is seeded data plus the worker and scheduler that keep it alive:
// active tasks exist only while a worker holds them, and scheduler entries
// only while a scheduler sends heartbeats.
type scene struct {
	client    *asynq.Client
	server    *asynq.Server
	scheduler *asynq.Scheduler
}

// startScene deletes every asynq key in the target Redis DB, then seeds it
// and starts the worker and scheduler. It returns once the data has settled.
func startScene(ctx context.Context, cfg sceneConfig) (*scene, error) {
	logf := cfg.Logf
	if logf == nil {
		logf = func(string, ...interface{}) {}
	}

	logf("deleting asynq:* keys in %s db %d", cfg.Redis.Addr, cfg.Redis.DB)
	if err := wipeAsynqKeys(ctx, cfg.Redis); err != nil {
		return nil, fmt.Errorf("wipe: %w", err)
	}

	s := &scene{client: asynq.NewClient(cfg.Redis)}
	insp := asynq.NewInspector(cfg.Redis)
	defer insp.Close()

	ok := false
	defer func() {
		if !ok {
			s.Stop()
		}
	}()

	// Phase 1: tasks the worker moves to retry, archived and completed.
	logf("enqueueing tasks the worker will retry, archive and complete")
	if _, err := s.enqueueAll(workerOutcomeTasks()); err != nil {
		return nil, err
	}
	// One worker slot per held task: once they all run, nothing else is
	// dequeued, so pending tasks stay pending.
	held := activeSlotTasks()
	s.server = asynq.NewServer(cfg.Redis, asynq.Config{
		Concurrency:     len(held),
		Queues:          workerQueues,
		RetryDelayFunc:  retryDelay,
		ShutdownTimeout: time.Second,
		LogLevel:        asynq.WarnLevel,
	})
	if err := s.server.Start(asynq.HandlerFunc(handle)); err != nil {
		return nil, fmt.Errorf("start worker: %w", err)
	}
	if err := waitFor(ctx, insp, func(infos []*asynq.QueueInfo) bool {
		for _, info := range infos {
			if info.Pending > 0 || info.Active > 0 {
				return false
			}
		}
		return true
	}); err != nil {
		return nil, fmt.Errorf("waiting for worker outcomes: %w", err)
	}

	// Phase 2: tasks that occupy every worker slot for as long as the scene runs.
	logf("enqueueing long-running tasks to hold every worker busy")
	if _, err := s.enqueueAll(held); err != nil {
		return nil, err
	}
	if err := waitFor(ctx, insp, func(infos []*asynq.QueueInfo) bool {
		active := 0
		for _, info := range infos {
			active += info.Active
		}
		return active == len(held)
	}); err != nil {
		return nil, fmt.Errorf("waiting for active tasks: %w", err)
	}

	// Phase 3: everything that stays put without a free worker.
	logf("enqueueing pending, scheduled and grouped tasks")
	if _, err := s.enqueueAll(restingTasks()); err != nil {
		return nil, err
	}
	toArchive, err := s.enqueueAll(handArchivedTasks())
	if err != nil {
		return nil, err
	}
	for _, ti := range toArchive {
		if err := insp.ArchiveTask(ti.Queue, ti.ID); err != nil {
			return nil, fmt.Errorf("archive %s/%s: %w", ti.Queue, ti.ID, err)
		}
	}
	if err := insp.PauseQueue(pausedQueue); err != nil {
		return nil, fmt.Errorf("pause %s: %w", pausedQueue, err)
	}

	s.scheduler = asynq.NewScheduler(cfg.Redis, &asynq.SchedulerOpts{LogLevel: asynq.WarnLevel})
	for _, e := range schedulerEntries() {
		if _, err := s.scheduler.Register(e.cronspec, e.task.task, e.task.opts...); err != nil {
			return nil, fmt.Errorf("register %q: %w", e.cronspec, err)
		}
	}
	if err := s.scheduler.Start(); err != nil {
		return nil, fmt.Errorf("start scheduler: %w", err)
	}

	ok = true
	return s, nil
}

// Stop shuts down the worker and scheduler. Active tasks go back to pending.
func (s *scene) Stop() {
	if s.scheduler != nil {
		s.scheduler.Shutdown()
	}
	if s.server != nil {
		s.server.Shutdown()
	}
	s.client.Close()
}

func (s *scene) enqueueAll(tasks []seedTask) ([]*asynq.TaskInfo, error) {
	infos := make([]*asynq.TaskInfo, 0, len(tasks))
	for _, t := range tasks {
		info, err := s.client.Enqueue(t.task, t.opts...)
		if err != nil {
			return nil, fmt.Errorf("enqueue %s: %w", t.task.Type(), err)
		}
		infos = append(infos, info)
	}
	return infos, nil
}

// handle is the seed worker. It acts on the task ID prefix; see prefixRetry.
func handle(ctx context.Context, t *asynq.Task) error {
	id, _ := asynq.GetTaskID(ctx)
	switch {
	case strings.HasPrefix(id, prefixRetry):
		return errors.New(longError(t.Type()))
	case strings.HasPrefix(id, prefixArchived):
		return fmt.Errorf("%s: %w", longError(t.Type()), asynq.SkipRetry)
	case strings.HasPrefix(id, prefixCompleted):
		_, err := t.ResultWriter().Write(resultFor(t))
		return err
	default:
		<-ctx.Done()
		return ctx.Err()
	}
}

// retryDelay puts retry tasks 2 to 6 hours out, so the Retry tab shows
// different "retry in" times and none come due while you look. The payload
// length is just a cheap way to vary the delay per task; RetryDelayFunc is
// not given the task ID.
func retryDelay(n int, _ error, t *asynq.Task) time.Duration {
	return time.Duration(2+len(t.Payload())%5)*time.Hour + time.Duration(n)*time.Hour
}

// waitFor polls the worker queues until cond holds for them.
func waitFor(ctx context.Context, insp *asynq.Inspector, cond func([]*asynq.QueueInfo) bool) error {
	tick := time.NewTicker(100 * time.Millisecond)
	defer tick.Stop()
	for {
		infos := make([]*asynq.QueueInfo, 0, len(workerQueues))
		for q := range workerQueues {
			// A queue's keys appear only once it holds a task; until then
			// GetQueueInfo errors and we keep polling.
			if info, err := insp.GetQueueInfo(q); err == nil {
				infos = append(infos, info)
			}
		}
		if len(infos) == len(workerQueues) && cond(infos) {
			return nil
		}
		select {
		case <-ctx.Done():
			return ctx.Err()
		case <-tick.C:
		}
	}
}

// wipeAsynqKeys deletes every key asynq owns in the target DB, which resets
// queues, tasks, stats, servers and scheduler entries alike.
func wipeAsynqKeys(ctx context.Context, opt asynq.RedisClientOpt) error {
	c := redis.NewClient(&redis.Options{
		Addr: opt.Addr, Username: opt.Username, Password: opt.Password,
		DB: opt.DB, TLSConfig: opt.TLSConfig,
	})
	defer c.Close()
	iter := c.Scan(ctx, 0, "asynq:*", 500).Iterator()
	var batch []string
	for key := range iter.Vals(ctx) {
		batch = append(batch, key)
		if len(batch) == 500 {
			if err := c.Del(ctx, batch...).Err(); err != nil {
				return err
			}
			batch = batch[:0]
		}
	}
	if err := iter.Err(); err != nil {
		return err
	}
	if len(batch) > 0 {
		return c.Del(ctx, batch...).Err()
	}
	return nil
}

func mustJSON(v interface{}) []byte {
	b, err := json.Marshal(v)
	if err != nil {
		panic(err)
	}
	return b
}
