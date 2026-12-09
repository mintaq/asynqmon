// Command seed fills a local Redis with asynq data for checking the asynqmon
// UI by hand: several queues, tasks in all seven states, groups, servers and
// scheduler entries. It deletes every asynq:* key in the target DB first, then
// keeps running so that active tasks stay active. Stop it with Ctrl-C.
//
//	go run ./tools/seed                       # 127.0.0.1:6379, DB 0
//	go run ./tools/seed --redis-db 3          # another DB
//	go run ./tools/seed --redis-addr redis:6379 --force
//
// With --fleet it seeds nothing and deletes nothing but its own leftovers:
// it runs 12 more servers, one per delivery_* queue, with some workers held
// busy, for the Servers grid. Run it next to the seed, and once more in a
// container (another host name) against the same Redis for a second host:
//
//	go run ./tools/seed --redis-db 2 --fleet
//
// See docs/manual-testing.md for the checklist that uses this data.
package main

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"log"
	"net"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/hibiken/asynq"
)

func main() {
	addr := flag.String("redis-addr", "127.0.0.1:6379", "address of the Redis server to seed")
	db := flag.Int("redis-db", 0, "Redis database number")
	password := flag.String("redis-password", "", "Redis password")
	force := flag.Bool("force", false, "allow wiping (or with --fleet, adding servers to) a Redis that is not on a loopback address")
	runFleet := flag.Bool("fleet", false, "seed nothing: run 12 servers, one per delivery_* queue, next to a seeded scene")
	flag.Parse()

	if err := checkWipeTarget(*addr, *force); err != nil {
		if *runFleet {
			log.Fatal("seed: refusing to add servers and tasks to a non-loopback Redis; pass --force if you mean it")
		}
		log.Fatalf("seed: %v", err)
	}

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	startCtx, cancel := context.WithTimeout(ctx, time.Minute)
	defer cancel()
	cfg := sceneConfig{
		Redis: asynq.RedisClientOpt{Addr: *addr, DB: *db, Password: *password},
		Logf:  log.Printf,
	}
	if *runFleet {
		f, err := startFleet(startCtx, cfg)
		if err != nil {
			log.Fatalf("seed: %v", err)
		}
		host, _ := os.Hostname()
		fmt.Printf(`
Running %d servers on %s, one per delivery_* queue, against %s db %d.
Open /servers in asynqmon. Run this once more in a container (another host
name) against the same Redis to see a second host. Ctrl-C stops them.
`, len(fleetPlan), host, *addr, *db)
		<-ctx.Done()
		log.Print("seed: shutting down the fleet")
		f.Stop()
		return
	}
	s, err := startScene(startCtx, cfg)
	if err != nil {
		log.Fatalf("seed: %v", err)
	}

	fmt.Printf(`
Seeded %s db %d. Point asynqmon at it, for example:

  go run ./cmd/asynqmon --redis-addr=%s --redis-db=%d

then open http://localhost:8080. Anchor tasks with fixed IDs, in queue default:

  /queues/default/tasks/pending01     long JSON payload
  /queues/default/tasks/pending02     binary payload
  /queues/default/tasks/active01      held active until this process stops
  /queues/default/tasks/scheduled01
  /queues/default/tasks/retry01       long error message
  /queues/default/tasks/archived02    long payload and error
  /queues/default/tasks/completed03   long result

Keep this running while you test (active tasks and scheduler entries need it).
Ctrl-C stops it; active tasks then go back to pending. Run it again to reset.
`, *addr, *db, *addr, *db)

	<-ctx.Done()
	log.Print("seed: shutting down")
	s.Stop()
}

// errNotLoopback is returned when the seed would wipe a Redis that may be
// shared with real apps.
var errNotLoopback = errors.New("refusing to delete asynq:* keys on a non-loopback Redis; pass --force if you mean it")

// checkWipeTarget decides whether it is safe to delete every asynq:* key on
// the Redis at addr (a "host:port" string, as given to --redis-addr).
// It returns nil when the wipe may go ahead, or errNotLoopback.
func checkWipeTarget(addr string, force bool) error {
	if force {
		return nil
	}
	host, _, err := net.SplitHostPort(addr)
	if err != nil {
		host = addr // no port given
	}
	// Name check only: resolving "localhost" would make the guard depend on DNS.
	if host == "localhost" {
		return nil
	}
	if ip := net.ParseIP(host); ip != nil && ip.IsLoopback() {
		return nil
	}
	return errNotLoopback
}
