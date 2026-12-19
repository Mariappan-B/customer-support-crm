import { useEffect, useState } from 'react';
import { LoaderCircle, Plus, Search, UsersRound } from 'lucide-react';
import { api, formatDate, type Customer } from '../api';
import { useAuth } from '../auth/AuthContext';
import { Avatar, CustomerForm } from './shared';
import { useWorkspace } from './WorkspaceLayout';

export function CustomersPage() {
  const { user } = useAuth();
  const { refreshKey, notify } = useWorkspace();
  const isAdmin = user?.role === 'ADMIN';
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [dialog, setDialog] = useState<{ customer?: Customer } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    api<Customer[]>('/customers')
      .then(result => { if (active) setCustomers(result); })
      .catch(err => { if (active) setError(err instanceof Error ? err.message : 'Unable to load customers.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [refreshKey]);

  const visibleCustomers = customers.filter(customer =>
    `${customer.name} ${customer.email}`.toLowerCase().includes(search.toLowerCase().trim()));

  async function removeCustomer(customer: Customer) {
    if (busyId) return;
    if (!window.confirm(`Delete ${customer.name}? This cannot be undone.`)) return;
    setBusyId(customer.id);
    setActionError('');
    try {
      await api<{ success: boolean }>(`/customers/${customer.id}`, 'DELETE');
      setCustomers(previous => previous.filter(item => item.id !== customer.id));
      notify('Customer deleted');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to delete the customer.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow"><span/> CUSTOMER DIRECTORY</div>
          <h1>Customers</h1>
          <p>{isAdmin ? 'Browse and manage customer contact information.' : 'Browse customer contact information.'}</p>
        </div>
        {isAdmin && <button className="primary" onClick={() => setDialog({})}><Plus size={18}/> New customer</button>}
      </div>
      {actionError && <div className="error-banner" role="alert"><span>{actionError}</span></div>}
      <section className="panel list-panel">
        <div className="list-heading">
          <div><h2>Customer directory</h2><p>{visibleCustomers.length} customers</p></div>
          <div className="search-box">
            <Search size={17}/>
            <input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search customers" aria-label="Search customers"/>
          </div>
        </div>
        {error ? <div className="error-banner" role="alert">{error}</div>
          : loading && !customers.length ? <div className="loading"><LoaderCircle size={20} className="spin"/> Loading customers…</div>
          : visibleCustomers.length ? (
            <div className="table-scroll">
              <table>
                <thead><tr><th>Customer</th><th>Email</th><th>Phone</th><th>Created</th>{isAdmin && <th>Actions</th>}</tr></thead>
                <tbody>{visibleCustomers.map((customer, index) => (
                  <tr key={customer.id}>
                    <td data-label=""><div className="person"><Avatar name={customer.name} index={index}/><strong>{customer.name}</strong></div></td>
                    <td data-label="Email">{customer.email}</td>
                    <td data-label="Phone" className="muted">{customer.phone ?? '—'}</td>
                    <td data-label="Created" className="muted">{formatDate(customer.createdAt)}</td>
                    {isAdmin && (
                      <td data-label="Actions">
                        <div className="row-actions">
                          <button className="small-button" onClick={() => setDialog({ customer })}>Edit</button>
                          <button className="small-button danger" disabled={busyId === customer.id} onClick={() => void removeCustomer(customer)}>Delete</button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}</tbody>
              </table>
            </div>
          ) : <div className="empty"><UsersRound size={25}/> No customers found.</div>}
      </section>
      {dialog && (
        <CustomerForm
          customer={dialog.customer}
          close={() => setDialog(null)}
          saved={() => { setDialog(null); notify('Customer saved'); }}
        />
      )}
    </>
  );
}
