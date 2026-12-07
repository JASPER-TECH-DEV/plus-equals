-- Which kind of app made the account, for the usage numbers on the admin
-- page. Accounts made before this was added stay null.
alter table accounts add column platform text check (platform in ('android', 'web'));
