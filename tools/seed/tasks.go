package main

import (
	"fmt"
	"strings"
	"time"

	"github.com/hibiken/asynq"
)

// The catalogue of seeded tasks. Queue "default" holds every one of the seven
// task states; the other queues add variety to the Dashboard (a paused queue,
// queues without a worker, a second group-bearing queue).
//
//	default   all 7 states, 3 groups, >1 page of pending tasks
//	critical  pending, active, scheduled, retry, completed
//	low       pending, scheduled, archived, 1 group
//	webhooks  pending, archived
//	reports   pending, scheduled; paused

const pausedQueue = "reports"

type seedTask struct {
	task *asynq.Task
	opts []asynq.Option
}

func newTask(typename string, payload []byte, opts ...asynq.Option) seedTask {
	return seedTask{task: asynq.NewTask(typename, payload), opts: opts}
}

// workerOutcomeTasks are processed once by the seed worker and end up in
// retry, archived or completed, depending on their ID prefix.
func workerOutcomeTasks() []seedTask {
	q := asynq.Queue
	id := asynq.TaskID
	keep := asynq.Retention(7 * 24 * time.Hour)
	return []seedTask{
		newTask("edd:recalculate", shopPayload("shop-a", 1), q("default"), id(prefixCompleted+"01"), keep),
		newTask("email:send", emailPayload("order-confirmation", 1042), q("default"), id(prefixCompleted+"02"), keep),
		newTask("report:generate", reportRequest("weekly-sales"), q("default"), id(prefixCompleted+"03"), keep, asynq.Timeout(10*time.Minute)),
		newTask("image:resize", []byte("plain text payload: products/sku-1009/front.png"), q("default"), id(prefixCompleted+"04"), asynq.Retention(time.Hour)),
		newTask("webhook:deliver", webhookPayload("orders/paid", 1043), q("default"), id(prefixRetry+"01"), asynq.MaxRetry(3)),
		newTask("email:send", emailPayload("shipping-update", 1044), q("default"), id(prefixRetry+"02"), asynq.MaxRetry(10)),
		newTask("edd:recalculate", shopPayload("shop-b", 3), q("default"), id(prefixRetry+"03")),
		newTask("webhook:deliver", webhookPayload("orders/cancelled", 1045), q("default"), id(prefixArchived+"01")),
		newTask("order:sync", longOrderPayload(1046), q("default"), id(prefixArchived+"02"), asynq.MaxRetry(5)),
		newTask("image:resize", binaryPayload(), q("default"), id(prefixArchived+"03")),

		newTask("billing:charge", chargePayload(1), q("critical"), id(prefixCompleted+"21"), keep),
		newTask("billing:charge", chargePayload(2), q("critical"), id(prefixCompleted+"22"), keep),
		newTask("billing:charge", chargePayload(3), q("critical"), id(prefixRetry+"21"), asynq.MaxRetry(25)),
	}
}

// activeSlotTasks block in the seed worker for as long as the scene runs.
// The worker gets exactly one slot per task here (see startScene).
func activeSlotTasks() []seedTask {
	day := asynq.Timeout(24 * time.Hour)
	return []seedTask{
		newTask("order:sync", longOrderPayload(1050), asynq.Queue("default"), asynq.TaskID("active01"), day),
		newTask("report:generate", reportRequest("monthly-inventory"), asynq.Queue("default"), asynq.TaskID("active02"), day),
		newTask("edd:recalculate", shopPayload("shop-c", 7), asynq.Queue("default"), asynq.TaskID("active03"), day),
		newTask("billing:charge", chargePayload(4), asynq.Queue("critical"), asynq.TaskID("active21"), day),
	}
}

// restingTasks stay where they are while the scene runs: pending (no free
// worker, or no worker at all), scheduled, or aggregating (the seed worker has
// no GroupAggregator, so groups are never flushed).
func restingTasks() []seedTask {
	var out []seedTask
	add := func(t seedTask) { out = append(out, t) }
	q := asynq.Queue
	now := time.Now()

	// default: named pending tasks for the task-details checklist, then
	// enough bulk tasks with random IDs to need a second page.
	add(newTask("order:sync", longOrderPayload(1060), q("default"), asynq.TaskID("pending01")))
	add(newTask("image:resize", binaryPayload(), q("default"), asynq.TaskID("pending02")))
	add(newTask("email:send", emailPayload("abandoned-cart", 1061), q("default"), asynq.TaskID("pending03"), asynq.Deadline(now.Add(48*time.Hour))))
	kinds := []string{"email:send", "edd:recalculate", "webhook:deliver", "image:resize"}
	for i := 0; i < 42; i++ {
		kind := kinds[i%len(kinds)]
		add(newTask(kind, smallPayload(kind, i), q("default")))
	}

	for i, d := range []time.Duration{10 * time.Minute, 45 * time.Minute, 3 * time.Hour, 26 * time.Hour} {
		add(newTask("email:send", emailPayload("review-request", 1070+i), q("default"),
			asynq.TaskID(fmt.Sprintf("scheduled%02d", i+1)), asynq.ProcessIn(d)))
	}
	add(newTask("report:generate", reportRequest("quarterly-summary"), q("default"),
		asynq.TaskID("scheduled05"), asynq.ProcessAt(now.Add(7*24*time.Hour)), asynq.Deadline(now.Add(8*24*time.Hour))))

	for shop, n := range map[string]int{"shop-a": 5, "shop-b": 3, "shop-c": 1} {
		for i := 0; i < n; i++ {
			add(newTask("analytics:event", eventPayload(shop, i), q("default"), asynq.Group("digest:"+shop+".myshopify.com")))
		}
	}

	// critical
	for i := 0; i < 5; i++ {
		add(newTask("billing:charge", chargePayload(10+i), q("critical")))
	}
	add(newTask("billing:charge", chargePayload(20), q("critical"), asynq.TaskID("scheduled21"), asynq.ProcessIn(2*time.Hour)))

	// low (its archived tasks come from handArchivedTasks)
	for i := 0; i < 12; i++ {
		add(newTask("catalog:reindex", smallPayload("catalog:reindex", i), q("low")))
	}
	for i := 0; i < 3; i++ {
		add(newTask("catalog:reindex", smallPayload("catalog:reindex", 100+i), q("low"), asynq.ProcessIn(time.Duration(i+1)*6*time.Hour)))
	}
	for i := 0; i < 4; i++ {
		add(newTask("inventory:sync", smallPayload("inventory:sync", i), q("low"), asynq.Group("batch:inventory")))
	}

	// webhooks (its archived tasks come from handArchivedTasks)
	for i := 0; i < 8; i++ {
		add(newTask("webhook:deliver", webhookPayload("products/update", 2000+i), q("webhooks")))
	}

	// reports (paused)
	for i := 0; i < 3; i++ {
		add(newTask("report:generate", reportRequest(fmt.Sprintf("daily-%d", i)), q("reports")))
	}
	add(newTask("report:generate", reportRequest("year-end"), q("reports"), asynq.ProcessIn(30*24*time.Hour)))
	add(newTask("report:generate", reportRequest("tax-export"), q("reports"), asynq.ProcessIn(12*time.Hour)))

	return out
}

// handArchivedTasks are enqueued as pending, then archived through the
// Inspector, the way an operator would from the UI. Unlike worker-archived
// tasks they have no error message.
func handArchivedTasks() []seedTask {
	q := asynq.Queue
	return []seedTask{
		newTask("catalog:reindex", smallPayload("catalog:reindex", 200), q("low"), asynq.TaskID("archived31")),
		newTask("catalog:reindex", smallPayload("catalog:reindex", 201), q("low"), asynq.TaskID("archived32")),
		newTask("webhook:deliver", webhookPayload("app/uninstalled", 2101), q("webhooks"), asynq.TaskID("archived41")),
		newTask("webhook:deliver", webhookPayload("app/uninstalled", 2102), q("webhooks"), asynq.TaskID("archived42")),
		newTask("webhook:deliver", webhookPayload("app/uninstalled", 2103), q("webhooks"), asynq.TaskID("archived43")),
	}
}

type schedulerEntry struct {
	cronspec string
	task     seedTask
}

// schedulerEntries fill the Schedulers page. Their intervals are long so the
// pending counts barely grow while the scene runs.
func schedulerEntries() []schedulerEntry {
	return []schedulerEntry{
		{"@every 30m", newTask("catalog:reindex", smallPayload("catalog:reindex", 999), asynq.Queue("low"))},
		{"0 3 * * *", newTask("report:generate", reportRequest("nightly"), asynq.Queue("reports"))},
		{"0 9 * * 1", newTask("email:send", emailPayload("weekly-digest", 0), asynq.Queue("default"))},
	}
}

/* ---------------------------------------------------------------------------
   Payloads, results and errors. Some are long on purpose, to show how the UI
   truncates and highlights them.
--------------------------------------------------------------------------- */

func shopPayload(shop string, rules int) []byte {
	return mustJSON(map[string]interface{}{
		"shop":       shop + ".myshopify.com",
		"rule_count": rules,
		"reason":     "shipping_profile_updated",
	})
}

func emailPayload(template string, order int) []byte {
	return mustJSON(map[string]interface{}{
		"template": template,
		"to":       fmt.Sprintf("customer-%d@example.com", order),
		"order_id": order,
		"locale":   "en",
	})
}

func webhookPayload(topic string, id int) []byte {
	return mustJSON(map[string]interface{}{
		"topic":        topic,
		"shop":         "shop-a.myshopify.com",
		"webhook_id":   fmt.Sprintf("wh_%06d", id),
		"target":       "https://hooks.example.com/asynq/" + strings.ReplaceAll(topic, "/", "-"),
		"attempted_at": "2026-12-08T10:00:00Z",
	})
}

func chargePayload(n int) []byte {
	return mustJSON(map[string]interface{}{
		"subscription_id": fmt.Sprintf("sub_%04d", n),
		"amount_cents":    999 + n*100,
		"currency":        "USD",
	})
}

func reportRequest(name string) []byte {
	return mustJSON(map[string]interface{}{"report": name, "format": "csv"})
}

func eventPayload(shop string, i int) []byte {
	return mustJSON(map[string]interface{}{"shop": shop, "event": "widget_viewed", "seq": i})
}

func smallPayload(kind string, i int) []byte {
	return mustJSON(map[string]interface{}{"kind": kind, "n": i})
}

// longOrderPayload is a few KB of nested JSON.
func longOrderPayload(order int) []byte {
	items := make([]map[string]interface{}, 0, 25)
	for i := 1; i <= 25; i++ {
		items = append(items, map[string]interface{}{
			"sku":      fmt.Sprintf("SKU-%04d", 1000+i),
			"title":    fmt.Sprintf("Organic cotton t-shirt, size %s, colour %d", []string{"S", "M", "L", "XL"}[i%4], i),
			"quantity": i%3 + 1,
			"price":    fmt.Sprintf("%d.99", 10+i),
			"properties": map[string]string{
				"gift_wrap": fmt.Sprint(i%2 == 0),
				"note":      "Please leave the parcel with the neighbour at number 12 if nobody is home.",
			},
		})
	}
	return mustJSON(map[string]interface{}{
		"order_id": order,
		"shop":     "shop-a.myshopify.com",
		"customer": map[string]string{"email": fmt.Sprintf("customer-%d@example.com", order), "country": "VN"},
		"shipping": map[string]string{"method": "standard", "zip": "700000"},
		"items":    items,
	})
}

// binaryPayload is not valid UTF-8, to show how the UI renders raw bytes.
func binaryPayload() []byte {
	return []byte{0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52, 0xff, 0xfe, 0x00, 0x01}
}

func resultFor(t *asynq.Task) []byte {
	rows := make([]map[string]interface{}, 0, 12)
	for i := 1; i <= 12; i++ {
		rows = append(rows, map[string]interface{}{"day": fmt.Sprintf("2026-12-%02d", i), "orders": 40 + i*3, "revenue": fmt.Sprintf("%d.50", 1200+i*75)})
	}
	return mustJSON(map[string]interface{}{
		"task_type":   t.Type(),
		"status":      "ok",
		"duration_ms": 1834,
		"output_url":  "https://storage.example.com/reports/2026/12/weekly-sales.csv",
		"rows":        rows,
	})
}

func longError(typename string) string {
	return fmt.Sprintf(`%s failed: POST https://hooks.example.com/asynq: 503 Service Unavailable
upstream response body: {"error":"temporarily_unavailable","message":"The service is overloaded. Retry after 120 seconds.","request_id":"req_7f3a9c21b4"}
    at deliver (internal/job/webhook.go:88)
    at process (internal/job/worker.go:41)`, typename)
}
