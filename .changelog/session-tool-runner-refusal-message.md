fix(tools): give the model the whole error message when the API refuses a tool's result

The session tool runner's error result has the error's `message`, which also shows the error code, request ID, path, type and details. It had only the status and the API's own message.
