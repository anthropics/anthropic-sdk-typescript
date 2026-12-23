fix(tools): stop reading session history after a terminal event

Once the session tool runner reads a terminal event, it stops without requesting a continuation page. A failed continuation can no longer trigger an unnecessary reconnect.
