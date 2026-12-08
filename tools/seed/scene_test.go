package main

import (
	"context"
	"testing"
	"time"

	"github.com/hibiken/asynq"
	"github.com/redis/go-redis/v9"
)

// testRedisDB is a database that nothing else on a dev machine should use:
// every test run wipes its asynq keys.
const testRedisDB = 15

func testRedis(t *testing.T) asynq.RedisClientOpt {
	t.Helper()
	opt := asynq.RedisClientOpt{Addr: "127.0.0.1:6379", DB: testRedisDB}
	c := redis.NewClient(&redis.Options{Addr: opt.Addr, DB: opt.DB})
	defer c.Close()
	ctx, cancel := context.WithTimeout(context.Background(), time.Second)
	defer cancel()
	if err := c.Ping(ctx).Err(); err != nil {
		t.Skipf("local Redis not reachable at %s: %v", opt.Addr, err)
	}
	return opt
}

func mustStart(t *testing.T, opt asynq.RedisClientOpt) *scene {
	t.Helper()
	ctx, cancel := context.WithTimeout(context.Background(), 60*time.Second)
	defer cancel()
	s, err := startScene(ctx, sceneConfig{Redis: opt})
	if err != nil {
		t.Fatalf("startScene: %v", err)
	}
	return s
}

func queueInfo(t *testing.T, insp *asynq.Inspector, qname string) *asynq.QueueInfo {
	t.Helper()
	info, err := insp.GetQueueInfo(qname)
	if err != nil {
		t.Fatalf("GetQueueInfo(%q): %v", qname, err)
	}
	return info
}

func TestSeedFillsEveryStateOfDefaultQueue(t *testing.T) {
	opt := testRedis(t)
	s := mustStart(t, opt)
	defer s.Stop()

	insp := asynq.NewInspector(opt)
	defer insp.Close()

	info := queueInfo(t, insp, "default")
	states := map[string]int{
		"pending":     info.Pending,
		"active":      info.Active,
		"scheduled":   info.Scheduled,
		"retry":       info.Retry,
		"archived":    info.Archived,
		"completed":   info.Completed,
		"aggregating": info.Aggregating,
	}
	for state, n := range states {
		if n == 0 {
			t.Errorf("queue default has no %s tasks", state)
		}
	}

	groups, err := insp.Groups("default")
	if err != nil {
		t.Fatalf("Groups: %v", err)
	}
	if len(groups) < 2 {
		t.Errorf("queue default has %d groups, want at least 2", len(groups))
	}
}

func TestSeedActiveTasksStayActive(t *testing.T) {
	opt := testRedis(t)
	s := mustStart(t, opt)
	defer s.Stop()

	insp := asynq.NewInspector(opt)
	defer insp.Close()

	before, err := insp.ListActiveTasks("default")
	if err != nil {
		t.Fatalf("ListActiveTasks: %v", err)
	}
	// Longer than asynq's 1s task-check interval, so a free worker would
	// have picked up a pending task by now.
	time.Sleep(3 * time.Second)
	after, err := insp.ListActiveTasks("default")
	if err != nil {
		t.Fatalf("ListActiveTasks: %v", err)
	}

	if len(before) == 0 || len(before) != len(after) {
		t.Fatalf("active tasks: %d before, %d after 3s; want the same non-zero count", len(before), len(after))
	}
	ids := map[string]bool{}
	for _, ti := range before {
		ids[ti.ID] = true
	}
	for _, ti := range after {
		if !ids[ti.ID] {
			t.Errorf("task %s became active during the wait; active set should not change", ti.ID)
		}
	}
	if info := queueInfo(t, insp, "default"); info.Pending == 0 {
		t.Error("pending tasks were drained while the scene was running")
	}
}

func TestSeedRerunGivesSameState(t *testing.T) {
	opt := testRedis(t)
	snapshot := func() map[string]asynq.QueueInfo {
		insp := asynq.NewInspector(opt)
		defer insp.Close()
		qnames, err := insp.Queues()
		if err != nil {
			t.Fatalf("Queues: %v", err)
		}
		out := map[string]asynq.QueueInfo{}
		for _, q := range qnames {
			info := queueInfo(t, insp, q)
			// Only the task counts are meant to repeat across runs.
			out[q] = asynq.QueueInfo{
				Pending: info.Pending, Active: info.Active, Scheduled: info.Scheduled,
				Retry: info.Retry, Archived: info.Archived, Completed: info.Completed,
				Aggregating: info.Aggregating, Groups: info.Groups, Paused: info.Paused,
			}
		}
		return out
	}

	first := mustStart(t, opt)
	want := snapshot()
	first.Stop()

	second := mustStart(t, opt)
	defer second.Stop()
	got := snapshot()

	if len(got) != len(want) {
		t.Fatalf("second run has %d queues, first had %d", len(got), len(want))
	}
	for q, w := range want {
		if g := got[q]; g != w {
			t.Errorf("queue %s: second run %+v, first run %+v", q, g, w)
		}
	}
}
