package main

import (
	"context"
	"errors"
	"fmt"
	"hash/fnv"
	"os"
	"strings"
	"sync"
	"time"

	"github.com/hibiken/asynq"
)

// fleetPlan is what --fleet runs: one Server per delivery_* queue, the way
// an app that runs a server per queue in every pod does, with some of each
// Server's Workers held busy. Between them the queues show every
// utilization level of the Servers grid: idle, busy, near full (75% and
// up) and full.
var fleetPlan = []struct {
	queue       string
	concurrency int
	busy        int // held tasks
}{
	{"delivery_ads", 5, 2},
	{"delivery_analytics", 2, 0},
	{"delivery_crm", 4, 3},
	{"delivery_email", 5, 5},
	{"delivery_inventory", 3, 1},
	{"delivery_invoices", 1, 0},
	{"delivery_push", 4, 4},
	{"delivery_reviews", 2, 1},
	{"delivery_search", 5, 4},
	{"delivery_shipping", 3, 0},
	{"delivery_sms", 1, 1},
	{"delivery_webhooks", 4, 1},
}

// fleetQueue reports whether qname is one of the fleet's queues, and its
// index in fleetPlan.
func fleetQueue(qname string) (int, bool) {
	for i, p := range fleetPlan {
		if p.queue == qname {
			return i, true
		}
	}
	return 0, false
}

// fleet is the Servers --fleet runs and the client that gave them work.
type fleet struct {
	client  *asynq.Client
	servers []*asynq.Server
}

// startFleet starts the fleet's Servers and holds their Workers busy. It
// deletes nothing, so it runs next to a seeded scene, and once more in a
// container (another Host) against the same Redis. It returns once every
// held task runs.
func startFleet(ctx context.Context, cfg sceneConfig) (*fleet, error) {
	logf := cfg.Logf
	if logf == nil {
		logf = func(string, ...interface{}) {}
	}
	insp := asynq.NewInspector(cfg.Redis)
	defer insp.Close()

	f := &fleet{client: asynq.NewClient(cfg.Redis)}
	ok := false
	defer func() {
		if !ok {
			f.Stop()
		}
	}()

	logf("starting %d servers, one per delivery_* queue", len(fleetPlan))
	for _, p := range fleetPlan {
		srv := asynq.NewServer(cfg.Redis, asynq.Config{
			Concurrency:     p.concurrency,
			Queues:          map[string]int{p.queue: 1},
			ShutdownTimeout: time.Second,
			LogLevel:        asynq.WarnLevel,
		})
		if err := srv.Start(asynq.HandlerFunc(handle)); err != nil {
			return nil, fmt.Errorf("start server for %s: %w", p.queue, err)
		}
		f.servers = append(f.servers, srv)
	}

	logf("enqueueing tasks that hold the fleet's workers busy")
	host, _ := os.Hostname()
	day := asynq.Timeout(24 * time.Hour)
	for _, p := range fleetPlan {
		// A task 30 days out, so that every queue exists (asynq creates a
		// queue with its first task), idle ones too. Its fixed ID keeps it
		// one per queue however many fleets run.
		anchor := asynq.NewTask("delivery:digest", mustJSON(map[string]string{"queue": p.queue}))
		if err := enqueueOnce(f.client, anchor, asynq.Queue(p.queue),
			asynq.TaskID(fleetAnchorID), asynq.ProcessIn(30*24*time.Hour)); err != nil {
			return nil, err
		}
		for i := 1; i <= p.busy; i++ {
			// It blocks in handle until shutdown, which puts it back in
			// pending. Its ID is fixed per Host, so the next run on this Host
			// finds it there instead of adding another, and two Hosts never
			// collide.
			payload := mustJSON(map[string]interface{}{"queue": p.queue, "slot": i})
			if err := enqueueOnce(f.client, asynq.NewTask("delivery:send", payload),
				asynq.Queue(p.queue), asynq.TaskID(fleetTaskID(host, p.queue, i)), day); err != nil {
				return nil, err
			}
		}
	}

	tick := time.NewTicker(250 * time.Millisecond)
	defer tick.Stop()
	for !fleetReady(insp, host, os.Getpid()) {
		select {
		case <-ctx.Done():
			return nil, fmt.Errorf("waiting for the fleet's workers: %w", ctx.Err())
		case <-tick.C:
		}
	}

	ok = true
	return f, nil
}

// enqueueOnce enqueues t unless a task with its ID is already there.
func enqueueOnce(c *asynq.Client, t *asynq.Task, opts ...asynq.Option) error {
	_, err := c.Enqueue(t, opts...)
	if err != nil && !errors.Is(err, asynq.ErrTaskIDConflict) {
		return fmt.Errorf("enqueue %s: %w", t.Type(), err)
	}
	return nil
}

// fleetAnchorID is the ID of the scheduled task that keeps each fleet queue
// in existence. No "-": the UI shows only an ID's part before the first one.
const fleetAnchorID = "fleetanchor"

// fleetTaskID is the ID of held task slot of queue on host, such as
// "fleet3f2a9c1esearch4": short, letters and digits only (no "-", see
// fleetAnchorID), never one of the prefixes handle acts on, and one per
// Host by a hash of its name.
func fleetTaskID(host, queue string, slot int) string {
	h := fnv.New32a()
	h.Write([]byte(host))
	return fmt.Sprintf("fleet%08x%s%d", h.Sum32(), strings.TrimPrefix(queue, "delivery_"), slot)
}

// fleetReady reports whether the fleet run by the process host:pid is up:
// its Servers have all sent a heartbeat, no fleet queue has a task waiting,
// and the Servers' heartbeats show every running task (they write their
// Workers every few seconds). With a second fleet on another Host, a task
// may run on either Host's Server.
func fleetReady(insp *asynq.Inspector, host string, pid int) bool {
	servers, err := insp.Servers()
	if err != nil {
		return false
	}
	own := make(map[string]bool)
	workers := make(map[string]int)
	for _, s := range servers {
		for q := range s.Queues {
			if s.Host == host && s.PID == pid {
				own[q] = true
			}
		}
		for _, w := range s.ActiveWorkers {
			workers[w.Queue]++
		}
	}
	for _, p := range fleetPlan {
		info, err := insp.GetQueueInfo(p.queue)
		if err != nil || !own[p.queue] || info.Pending > 0 ||
			info.Active < p.busy || workers[p.queue] != info.Active {
			return false
		}
	}
	return true
}

// Stop shuts the fleet's Servers down. Their held tasks go back to pending,
// where the next startFleet on this Host finds them.
func (f *fleet) Stop() {
	// In parallel: each waits out its ShutdownTimeout for the held tasks.
	var wg sync.WaitGroup
	for _, s := range f.servers {
		wg.Add(1)
		go func(s *asynq.Server) {
			defer wg.Done()
			s.Shutdown()
		}(s)
	}
	wg.Wait()
	f.client.Close()
}
