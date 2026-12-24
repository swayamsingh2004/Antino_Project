import { useEffect, useState } from 'react';
import { api, roleNames, type Employee } from '../api.ts';

/** Shows whatever the server returns: everyone for HR, the team for a manager, one row for an employee. */
export function Employees() {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    api<Employee[]>('/employees').then(setEmployees, (problem) => setError(problem.message));
  }, []);

  return (
    <section>
      <h1>Employees</h1>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="card scroll">
        <table>
          <thead>
            <tr>
              <th>Code</th><th>Name</th><th>Email</th><th>Department</th>
              <th>Job title</th><th>Role</th><th>Manager</th><th>Joined</th>
            </tr>
          </thead>
          <tbody>
            {employees.map((employee) => (
              <tr key={employee.id}>
                <td>{employee.employee_code}</td>
                <td>{employee.name}</td>
                <td>{employee.email}</td>
                <td>{employee.department}</td>
                <td>{employee.job_title}</td>
                <td>{roleNames[employee.role]}</td>
                <td>{employee.manager_name ?? 'None'}</td>
                <td>{employee.join_date}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
