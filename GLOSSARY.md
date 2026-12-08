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
