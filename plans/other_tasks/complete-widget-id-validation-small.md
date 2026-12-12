# Reject malformed widget payload IDs at the runtime

Return the missing-widget response when an identifier cannot match a PostgreSQL UUID, before sending a database request. Keep PostgreSQL's supported case and hyphen formats that already fit the public URL.

- [x] Cover malformed requests at the worker entry point and accepted formats at the data boundary.
- [x] Run the repository verifier.
