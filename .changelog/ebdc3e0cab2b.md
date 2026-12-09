fix(client): end streams that receive no data for 5 minutes

Set `streamIdleTimeout` on the client or a request to change the limit, or to `null` to turn it off.
