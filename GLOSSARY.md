# asynqmon

The web console for inspecting and operating asynq task queues, either embedded in an app or run as its own binary.

## Access

**Operator**:
The one person who uses the console to inspect and act on queues. There is a single Operator per console, not a set of users with roles.
_Avoid_: User, admin, account

**Credentials**:
The one username and password pair the console is started with. When given, only someone who presents them becomes the Operator.
_Avoid_: Account, login

**Session**:
The period, after the Operator logs in with the Credentials, during which the console recognises them without asking again. It ends at logout or when it expires.
_Avoid_: Token, cookie, auth

**Read-only mode**:
A console setting under which the Operator may look but not change any queue or task.
_Avoid_: View-only, safe mode

## Servers

**Host**:
The machine or pod that runs one or more Servers.
_Avoid_: Pod, node, machine

**Server**:
One asynq process that processes tasks. It runs on one Host and serves one or more queues with a fixed number of Workers.
_Avoid_: Worker server, instance

**Worker**:
One slot of a Server, which runs one task at a time.
_Avoid_: Goroutine, thread

**Capacity**:
The number of Workers a Server has. The Capacity of a queue on a Host is the sum over the Servers on that Host that serve the queue.
_Avoid_: Concurrency, size

**Busy**:
The number of Workers that are running a task.
_Avoid_: Active workers, in use

**Shared capacity**:
The Capacity of a Server that serves several queues, which those queues compete for. A queue's Capacity on a Host is then an upper bound, not Workers set aside for it.
_Avoid_: Shared concurrency
