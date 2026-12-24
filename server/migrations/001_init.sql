-- btree_gist lets one exclusion constraint combine "=" on a number with "&&" on a date range.
CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE TABLE employees (
  id            integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  employee_code text NOT NULL UNIQUE,
  name          text NOT NULL,
  email         text NOT NULL UNIQUE CHECK (email = lower(email)),
  phone         text NOT NULL DEFAULT '',
  address       text NOT NULL DEFAULT '',
  department    text NOT NULL,
  job_title     text NOT NULL,
  role          text NOT NULL CHECK (role IN ('hr_admin', 'manager', 'employee')),
  manager_id    integer REFERENCES employees (id),
  join_date     date NOT NULL,
  active        boolean NOT NULL DEFAULT true,
  password_hash text NOT NULL,
  CHECK (manager_id <> id)
);

CREATE TABLE holidays (
  date date PRIMARY KEY,
  name text NOT NULL
);

CREATE TABLE attendance (
  employee_id integer NOT NULL REFERENCES employees (id),
  date        date NOT NULL,
  status      text NOT NULL CHECK (status IN ('present', 'absent', 'half_day')),
  PRIMARY KEY (employee_id, date)
);

CREATE TABLE leave_requests (
  id          integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  employee_id integer NOT NULL REFERENCES employees (id),
  type        text NOT NULL CHECK (type IN ('casual', 'sick')),
  start_date  date NOT NULL,
  end_date    date NOT NULL,
  days        integer NOT NULL CHECK (days > 0), -- working days only
  reason      text NOT NULL DEFAULT '',
  status      text NOT NULL DEFAULT 'pending'
              CHECK (status IN ('pending', 'approved', 'rejected', 'cancelled')),
  created_at  timestamptz NOT NULL DEFAULT now(),
  decided_by  integer REFERENCES employees (id),
  decided_at  timestamptz,
  CHECK (end_date >= start_date),
  -- One employee cannot have two live requests that share a day.
  -- '[]' means both the start and end dates are included.
  CONSTRAINT leave_no_overlap EXCLUDE USING gist (
    employee_id WITH =,
    daterange(start_date, end_date, '[]') WITH &&
  ) WHERE (status IN ('pending', 'approved'))
);
