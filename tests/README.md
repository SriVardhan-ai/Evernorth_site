# Portal tests

From the checkout root, follow [setup](../SETUP.md) and run

```sh
python -m unittest discover -s tests -p test_server.py
node frontend/check-rls.mjs
python -m verify.runner --suite all
(cd frontend && node check-view.cjs)
```

The isolated RLS test applies both migrations with the local Supabase shim in an in-memory database. The view test uses a mock session to render the saved report. These tests require no hosted credentials.

## Optional PostgREST integration tests

The original integration scripts use a separate local Postgres and PostgREST fixture. Install pgserver, psycopg with binary support and PostgREST. Adjust paths in localdb.py for your system. Apply local_shim.sql followed by both migrations to an empty local database. Use a stub for auth user creation in data_gen/seed.py and run federated/run.py before invoking tests/test_rls.py and tests/check_member_data.py. The frontend API integration test in test_api.mjs also needs test tokens.
