package main

import (
	"context"
	"sort"
	"testing"
	"time"

	"github.com/hibiken/asynq"
)

func mustStartFleet(t *testing.T, opt asynq.RedisClientOpt) *fleet {
	t.Helper()
	ctx, cancel := context.WithTimeout(context.Background(), 60*time.Second)
	defer cancel()
	f, err := startFleet(ctx, sceneConfig{Redis: opt})
	if err != nil {
		t.Fatalf("startFleet: %v", err)
	}
	return f
}

// fleetServers lists the running servers that serve a delivery_* queue, by
// queue name.
func fleetServers(t *testing.T, insp *asynq.Inspector) map[string]*asynq.ServerInfo {
	t.Helper()
	servers, err := insp.Servers()
	if err != nil {
		t.Fatalf("Servers: %v", err)
	}
	byQueue := make(map[string]*asynq.ServerInfo)
	for _, s := range servers {
		for q := range s.Queues {
			if _, ok := fleetQueue(q); ok {
				byQueue[q] = s
			}
		}
	}
	return byQueue
}

func TestFleetRunsOneServerPerQueueWithItsWorkersBusy(t *testing.T) {
	opt := testRedis(t)
	if err := wipeAsynqKeys(context.Background(), opt); err != nil {
		t.Fatal(err)
	}
	f := mustStartFleet(t, opt)
	defer f.Stop()

	insp := asynq.NewInspector(opt)
	defer insp.Close()

	byQueue := fleetServers(t, insp)
	if len(byQueue) != len(fleetPlan) || len(fleetPlan) != 12 {
		t.Fatalf("got servers for %d queues, want 12", len(byQueue))
	}
	levels := map[string]int{}
	for _, p := range fleetPlan {
		s := byQueue[p.queue]
		if s == nil {
			t.Fatalf("no server serves %s", p.queue)
		}
		if len(s.Queues) != 1 {
			t.Errorf("%s: server serves %d queues, want 1", p.queue, len(s.Queues))
		}
		if s.Concurrency != p.concurrency {
			t.Errorf("%s: concurrency %d, want %d", p.queue, s.Concurrency, p.concurrency)
		}
		if got := len(s.ActiveWorkers); got != p.busy {
			t.Errorf("%s: %d workers busy, want %d", p.queue, got, p.busy)
		}
		if info := queueInfo(t, insp, p.queue); info.Active != p.busy || info.Pending != 0 {
			t.Errorf("%s: %d active, %d pending; want %d active, 0 pending", p.queue, info.Active, info.Pending, p.busy)
		}
		switch r := float64(p.busy) / float64(p.concurrency); {
		case p.busy == 0:
			levels["idle"]++
		case r >= 1:
			levels["full"]++
		case r >= 0.75:
			levels["nearFull"]++
		default:
			levels["busy"]++
		}
	}
	// The grid shows every utilization level.
	for _, l := range []string{"idle", "busy", "nearFull", "full"} {
		if levels[l] == 0 {
			t.Errorf("no queue is %s: %v", l, levels)
		}
	}
}

func TestFleetLeavesTheSeededDataAlone(t *testing.T) {
	opt := testRedis(t)
	s := mustStart(t, opt)
	defer s.Stop()

	insp := asynq.NewInspector(opt)
	defer insp.Close()
	queuesBefore, err := insp.Queues()
	if err != nil {
		t.Fatal(err)
	}
	before := map[string]asynq.QueueInfo{}
	for _, q := range queuesBefore {
		before[q] = *queueInfo(t, insp, q)
	}

	f := mustStartFleet(t, opt)
	defer f.Stop()

	for q, b := range before {
		a := queueInfo(t, insp, q)
		if a.Size != b.Size || a.Pending != b.Pending || a.Active != b.Active ||
			a.Scheduled != b.Scheduled || a.Retry != b.Retry ||
			a.Archived != b.Archived || a.Completed != b.Completed ||
			a.Aggregating != b.Aggregating {
			t.Errorf("queue %s changed: %+v, was %+v", q, a, b)
		}
	}
	queues, err := insp.Queues()
	if err != nil {
		t.Fatal(err)
	}
	sort.Strings(queues)
	if len(queues) != len(queuesBefore)+len(fleetPlan) {
		t.Errorf("queues = %v, want the seeded ones plus the %d delivery_* queues", queues, len(fleetPlan))
	}
}

func TestFleetRerunDoesNotPileUpTasks(t *testing.T) {
	opt := testRedis(t)
	if err := wipeAsynqKeys(context.Background(), opt); err != nil {
		t.Fatal(err)
	}
	// Stopping puts the held tasks back in pending; the next run must not
	// run them on top of its own.
	mustStartFleet(t, opt).Stop()
	f := mustStartFleet(t, opt)
	defer f.Stop()

	insp := asynq.NewInspector(opt)
	defer insp.Close()
	for _, p := range fleetPlan {
		if info := queueInfo(t, insp, p.queue); info.Active != p.busy || info.Pending != 0 {
			t.Errorf("%s: %d active, %d pending; want %d active, 0 pending", p.queue, info.Active, info.Pending, p.busy)
		}
	}
}
