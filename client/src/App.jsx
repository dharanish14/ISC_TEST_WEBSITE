import React, { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  AreaChart, Area, BarChart, Bar, ResponsiveContainer, CartesianGrid,
  XAxis, YAxis, Tooltip, PieChart, Pie, Cell
} from 'recharts';
import {
  ShieldCheck, LayoutDashboard, Users, KeyRound, ChartNoAxesCombined,
  Settings2, Search, Plus, Download, Bell, ChevronDown, ChevronLeft,
  ChevronRight, MapPin, Pencil, Trash2, X, BriefcaseBusiness, Building2,
  RefreshCw, Menu, Check, Copy, Database, UserRound, Sun, Moon, ArrowUpRight,
  Sparkles, SlidersHorizontal, Activity, Mail, MoreHorizontal, LogOut
} from 'lucide-react';

const blank = {
  username: '', employeeId: '', firstname: '', lastname: '', preferredName: '',
  email: '', department: 'IT', location: 'Chennai', employeeType: 'Employee',
  company: 'ABC Technologies', description: '', status: 'active'
};
const palette = ['#7667E8', '#36B99A', '#F2A95B', '#E77AA7', '#5A9DEB', '#A18AEF'];

async function request(url, opt = {}) {
  const response = await fetch(url, {
    ...opt,
    headers: { 'Content-Type': 'application/json', ...(opt.headers || {}) }
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'Request failed');
  return data;
}

function App() {
  const [rows, setRows] = useState([]);
  const [auth, setAuth] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [loginUser, setLoginUser] = useState('');
  const [loginPass, setLoginPass] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loginBusy, setLoginBusy] = useState(false);
  const [authMode, setAuthMode] = useState('login');
  const [registerForm, setRegisterForm] = useState({ fullName: '', username: '', email: '', password: '' });
  const [registerMessage, setRegisterMessage] = useState('');
  const [accountPassword, setAccountPassword] = useState({ currentPassword: '', newPassword: '' });
  const [adminData, setAdminData] = useState({ registrations: [], notifications: [], unread: 0 });
  const [adminLoading, setAdminLoading] = useState(false);
  const [apiTokens, setApiTokens] = useState([]);
  const [apiTokenName, setApiTokenName] = useState('SailPoint ISC');
  const [newApiToken, setNewApiToken] = useState('');
  const [apiTokenBusy, setApiTokenBusy] = useState(false);
  const [serviceHealth, setServiceHealth] = useState(null);
  const [healthLoading, setHealthLoading] = useState(false);
  const [passwordFocused, setPasswordFocused] = useState(false);
  const [mascotLook, setMascotLook] = useState({ x: 0, y: 0 });
  const [stats, setStats] = useState(null);
  const [ents, setEnts] = useState([]);
  const [search, setSearch] = useState('');
  const [dep, setDep] = useState('All departments');
  const [status, setStatus] = useState('all');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modal, setModal] = useState(false);
  const [edit, setEdit] = useState(null);
  const [form, setForm] = useState(blank);
  const [deleting, setDeleting] = useState(null);
  const [toast, setToast] = useState('');
  const [tab, setTab] = useState('Overview');
  const [menu, setMenu] = useState(false);
  const [theme, setTheme] = useState(() => localStorage.getItem('northstar-theme') || 'light');
  const limit = 8;

  const load = async () => {
    setLoading(true);
    try {
      const [employeeResult, statResult, entitlementResult] = await Promise.all([
        request(`/api/employees?search=${encodeURIComponent(search)}&department=${encodeURIComponent(dep)}&status=${status}&page=${page}&limit=${limit}`),
        request('/api/stats'), request('/api/entitlements')
      ]);
      setRows(employeeResult.data);
      setTotal(employeeResult.total);
      setStats(statResult);
      setEnts(entitlementResult);
      setError('');
    } catch (err) { setError(err.message); }
    finally { setLoading(false); }
  };

  useEffect(() => {
    request('/api/auth/me').then(result => setAuth(result.user)).catch(() => setAuth(null)).finally(() => setAuthReady(true));
  }, []);

  const register = async event => {
    event.preventDefault(); setLoginBusy(true); setLoginError(''); setRegisterMessage('');
    try {
      const result=await request('/api/auth/register',{method:'POST',body:JSON.stringify(registerForm)});
      setRegisterMessage(result.message); setAuthMode('login'); setLoginUser(registerForm.username); setLoginPass('');
      setRegisterForm({fullName:'',username:'',email:'',password:''});
    } catch(err){setLoginError(err.message);}
    finally{setLoginBusy(false);}
  };
  const changePassword = async event => {
    event.preventDefault();
    try {
      const result=await request('/api/auth/change-password',{method:'POST',body:JSON.stringify(accountPassword)});
      setToast(result.message); setAccountPassword({currentPassword:'',newPassword:''});
    } catch(err){setToast(err.message);}
  };
  const loadApiTokens = async () => {
    try { setApiTokens(await request('/api/admin/api-tokens')); }
    catch(err){setToast(err.message);}
  };
  const createApiToken = async event => {
    event.preventDefault(); setApiTokenBusy(true); setNewApiToken('');
    try {
      const result=await request('/api/admin/api-tokens',{method:'POST',body:JSON.stringify({name:apiTokenName})});
      setNewApiToken(result.token); setApiTokenName('SailPoint ISC'); await loadApiTokens();
      setToast('API token created. Copy it now; it will not be shown again.');
    } catch(err){setToast(err.message);}
    finally{setApiTokenBusy(false);}
  };
  const revokeApiToken = async id => {
    try { await request(`/api/admin/api-tokens/${id}`,{method:'DELETE'}); setToast('API token revoked'); setNewApiToken(''); await loadApiTokens(); }
    catch(err){setToast(err.message);}
  };
  const loadAdminData = async () => {
    setAdminLoading(true);
    try { setAdminData(await request('/api/admin/registrations')); }
    catch(err){setToast(err.message);}
    finally{setAdminLoading(false);}
  };
  const reviewRegistration = async (id,decision) => {
    try { await request(`/api/admin/registrations/${id}`,{method:'PATCH',body:JSON.stringify({decision})}); setToast(decision==='approve'?'Account approved':'Registration rejected'); await loadAdminData(); }
    catch(err){setToast(err.message);}
  };
  const checkServiceHealth = async () => {
    setHealthLoading(true);
    try { const result = await request('/api/health'); setServiceHealth(result); setToast('Connection check completed'); }
    catch (err) { setServiceHealth({ status: 'error', error: err.message }); setToast(err.message); }
    finally { setHealthLoading(false); }
  };
  const markNotificationsRead = async () => {
    try { await request('/api/admin/notifications/read',{method:'PATCH'}); await loadAdminData(); }
    catch(err){setToast(err.message);}
  };
  const signIn = async event => {
    event.preventDefault(); setLoginBusy(true); setLoginError('');
    try { const result=await request('/api/auth/login',{method:'POST',body:JSON.stringify({username:loginUser,password:loginPass})}); setAuth(result.user); setLoginPass(''); }
    catch(err){setLoginError(err.message);}
    finally{setLoginBusy(false);}
  };
  const signOut = async () => { try { await request('/api/auth/logout',{method:'POST'}); } finally { setAuth(null); setRows([]); setStats(null); setTab('Overview'); } };

  useEffect(() => {
    if (!auth) return;
    const timer = setTimeout(load, 180);
    return () => clearTimeout(timer);
  }, [search, dep, status, page, auth]);
  useEffect(() => { if (auth?.role === 'admin' && (tab === 'Admin' || tab === 'Activity log')) loadAdminData(); if (auth?.role === 'admin' && tab === 'Settings') loadApiTokens(); }, [auth, tab]);

  useEffect(() => {
    localStorage.setItem('northstar-theme', theme);
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(''), 3000);
    return () => clearTimeout(timer);
  }, [toast]);

  const departments = useMemo(
    () => ['All departments', ...(stats?.departments || []).map(item => item.name)],
    [stats]
  );
  const pages = Math.max(1, Math.ceil(total / limit));
  const openAdd = () => { setEdit(null); setForm(blank); setModal(true); };
  const openEdit = employee => { setEdit(employee); setForm({ ...blank, ...employee }); setModal(true); };

  const save = async event => {
    event.preventDefault();
    try {
      const body = { ...form, description: form.description || `${form.employeeType} - ${form.department}` };
      await request(edit ? `/api/employees/${edit.id}` : '/api/employees', {
        method: edit ? 'PUT' : 'POST', body: JSON.stringify(body)
      });
      setModal(false); setToast(edit ? 'Employee updated successfully' : 'Employee added successfully');
      await load();
    } catch (err) { setToast(err.message); }
  };

  const remove = async () => {
    try {
      await request(`/api/employees/${deleting.id}`, { method: 'DELETE' });
      setToast(`${deleting.firstname} deleted`); setDeleting(null); await load();
    } catch (err) { setToast(err.message); }
  };

  const exportCsv = () => {
    const keys = ['id', 'username', 'employeeId', 'firstname', 'lastname', 'preferredName', 'email', 'department', 'location', 'employeeType', 'company', 'description', 'status'];
    const csv = [keys.join(','), ...rows.map(employee => keys.map(key => `"${String(employee[key] ?? '').replaceAll('"', '""')}"`).join(','))].join('\n');
    const anchor = document.createElement('a');
    anchor.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    anchor.download = 'employees.csv'; anchor.click(); URL.revokeObjectURL(anchor.href);
  };

  const navItems = [
    { name: 'Overview', icon: LayoutDashboard },
    { name: 'Employees', icon: Users },
    { name: 'Analytics', icon: ChartNoAxesCombined },
    { name: 'Entitlements', icon: KeyRound },
    ...(auth?.role === 'admin' ? [{ name: 'Admin', icon: ShieldCheck }] : [])
  ];

  if (!authReady) return <div className="auth-screen"><div className="auth-card"><div className="brand-mark"><ShieldCheck size={23}/></div><h1>Northstar</h1><p>Checking your secure session…</p></div></div>;
  if (!auth) return <div className="auth-screen auth-screen-premium"><div className="auth-ambient ambient-one"/><div className="auth-ambient ambient-two"/><div className="auth-stars" aria-hidden="true"/><AnimatePresence mode="wait"><motion.form key={authMode} className="auth-card auth-card-glass" onSubmit={authMode==='login'?signIn:register} initial={{opacity:0,y:12}} animate={{opacity:1,y:0}} exit={{opacity:0,y:-8}} transition={{duration:.22}} onMouseMove={event=>{const r=event.currentTarget.getBoundingClientRect();setMascotLook({x:Math.max(-1,Math.min(1,((event.clientX-r.left)/r.width-.5)*2)),y:Math.max(-1,Math.min(1,((event.clientY-r.top)/r.height-.5)*2))})}} onMouseLeave={()=>setMascotLook({x:0,y:0})}><div className="mascot-stage"><LoginMascot look={mascotLook} sneaking={passwordFocused}/><span className="mascot-sparkle sparkle-a">✦</span><span className="mascot-sparkle sparkle-b">✧</span></div><div className="auth-brandline"><span className="brand-mark"><ShieldCheck size={22}/></span><span><b>northstar</b><small>IDENTITY CONSOLE</small></span></div><div className="page-eyebrow">{authMode==='login'?'YOUR WORKSPACE AWAITS':'JOIN THE WORKSPACE'}</div><h1>{authMode==='login'?'Welcome back':'Create account'}<span className="auth-title-dot">.</span></h1><p className="auth-subtitle">{authMode==='login'?'Sign in to your workforce identity console.':'Register with your details. An administrator will review your request.'}</p>{authMode==='register'&&<label>Full name<input value={registerForm.fullName} onChange={e=>setRegisterForm({...registerForm,fullName:e.target.value})} placeholder="Your full name" autoComplete="name" required /></label>}<label>Username<input autoComplete="username" value={authMode==='login'?loginUser:registerForm.username} onChange={e=>authMode==='login'?setLoginUser(e.target.value):setRegisterForm({...registerForm,username:e.target.value})} placeholder="Enter your username" required /></label>{authMode==='register'&&<label>Email address<input type="email" autoComplete="email" value={registerForm.email} onChange={e=>setRegisterForm({...registerForm,email:e.target.value})} placeholder="you@company.com" required /></label>}<label>Password<input type="password" autoComplete={authMode==='login'?'current-password':'new-password'} value={authMode==='login'?loginPass:registerForm.password} onFocus={()=>setPasswordFocused(true)} onBlur={()=>setPasswordFocused(false)} onChange={e=>authMode==='login'?setLoginPass(e.target.value):setRegisterForm({...registerForm,password:e.target.value})} placeholder={authMode==='login'?'Enter your password':'At least 8 characters'} minLength={authMode==='register'?8:undefined} required /></label>{loginError&&<div className="auth-error">{loginError}</div>}{registerMessage&&<div className="auth-success">{registerMessage}</div>}<button className="button-primary auth-submit" disabled={loginBusy}>{loginBusy?(authMode==='login'?'Signing in…':'Registering…'):(authMode==='login'?'Sign in securely':'Submit registration')}<span aria-hidden="true">↗</span></button><button type="button" className="auth-mode-switch" onClick={()=>{setAuthMode(authMode==='login'?'register':'login');setLoginError('');setRegisterMessage('');}}>{authMode==='login'?"New to Northstar? Create an account":"Already registered? Sign in"}</button><small className="auth-footnote"><ShieldCheck size={13}/> New accounts require administrator approval.</small></motion.form></AnimatePresence></div>;

  return (
    <div className={`app-shell ${theme}`}>
      <aside className={`sidebar ${menu ? 'show' : ''}`}>
        <div className="brand">
          <div className="brand-mark"><ShieldCheck size={23} /></div>
          <div><b>northstar</b><small>IDENTITY CONSOLE</small></div>
          <button className="close-menu icon-button" onClick={() => setMenu(false)} aria-label="Close menu"><X /></button>
        </div>
        <button className="workspace-switch" onClick={() => setToast('ABC Technologies is the only configured workspace.')} title="Current workspace">
          <span className="workspace-avatar">A</span>
          <span className="workspace-copy"><b>ABC Technologies</b><small>Workspace · Demo</small></span>
          <ChevronDown size={16} />
        </button>
        <div className="nav-caption">WORKSPACE</div>
        <nav className="main-nav">
          {navItems.map(({ name, icon: Icon }) => (
            <button key={name} className={`nav-link ${tab === name ? 'active' : ''}`} onClick={() => { setTab(name); setMenu(false); }}>
              <Icon size={18} /><span>{name}</span>
              {name === 'Employees' && <em>{stats?.total ?? '—'}</em>}
            </button>
          ))}
        </nav>
        <div className="nav-caption manage-caption">MANAGE</div>
        <nav className="main-nav">
          <button className={`nav-link ${tab === 'Integrations' ? 'active' : ''}`} onClick={() => setTab('Integrations')}><Building2 size={18} /><span>Integrations</span></button>
          <button className={`nav-link ${tab === 'Activity log' ? 'active' : ''}`} onClick={() => setTab('Activity log')}><Activity size={18} /><span>Activity log</span></button>
          <button className={`nav-link ${tab === 'Settings' ? 'active' : ''}`} onClick={() => setTab('Settings')}><Settings2 size={18} /><span>Settings</span></button>
        </nav>
        <div className="sidebar-bottom">
          <div className="connection-card"><div className="connection-top"><span><i /> SYSTEM STATUS</span><b>OPERATIONAL</b></div><strong>Employee service is ready</strong><small>Neon PostgreSQL · Demo workspace</small></div>
          <div className="profile"><div className="profile-avatar">{auth.username.slice(0,2).toUpperCase()}</div><span><b>{auth.username}</b><small>{auth.role} account</small></span><button className="signout-button" onClick={signOut} title="Sign out"><LogOut size={16}/><span>Sign out</span></button></div>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="topbar-left"><button className="hamb icon-button" onClick={() => setMenu(true)} aria-label="Open menu"><Menu /></button><div className="breadcrumb">Workspace <span>/</span> <b>{tab}</b></div></div>
          <div className="topbar-right">
            <label className="top-search"><Search size={16} /><input value={search} onChange={event => { setSearch(event.target.value); setPage(1); }} placeholder="Search employees..." /></label>
            <button className="theme-toggle" onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')} title={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`}>
              {theme === 'light' ? <Moon size={17} /> : <Sun size={17} />}<span>{theme === 'light' ? 'Dark' : 'Light'} mode</span>
            </button>
            <button className="notification-button" aria-label="Notifications" title={auth.role==='admin'?'Open registration notifications':'No notifications available'} onClick={()=>auth.role==='admin'?setTab('Admin'):setToast('You have no new notifications.')}><Bell size={18} />{auth.role==='admin'&&<i />}</button>
            <button className="top-signout" onClick={signOut} title="Log out of Northstar"><LogOut size={16}/><span>Log out</span></button>
            <button className="top-avatar top-avatar-button" title="Open account settings" onClick={()=>setTab('Settings')}>{auth.username.slice(0,2).toUpperCase()}</button>
          </div>
        </header>

        <section className="page-content">
          <AnimatePresence mode="wait">
            {tab === 'Overview' && (
              <motion.div key="overview" className="page-stack" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: .25 }}>
                <div className="welcome-banner">
                  <div className="welcome-copy"><div className="eyebrow"><Sparkles size={14} /> YOUR WORKSPACE AT A GLANCE</div><h1>Good day, Admin <span>✦</span></h1><p>Here’s what’s happening across your identity workspace today.</p><div className="welcome-actions">{auth.role==='admin' && <button className="button-primary" onClick={openAdd}><Plus size={17} /> Add employee</button>}<button className="button-soft" onClick={() => setTab('Analytics')}>Explore analytics <ArrowUpRight size={16} /></button></div></div>
                  <div className="welcome-art"><div className="orbit orbit-one" /><div className="orbit orbit-two" /><div className="hero-shield"><ShieldCheck size={48} /></div><div className="float-chip chip-one"><Users size={15} /> Workforce</div><div className="float-chip chip-two"><Activity size={15} /> Identity health</div></div>
                </div>
                <div className="section-heading"><div><h2>Workspace overview</h2><p>A quick summary of your employee directory.</p></div><span className="live-pill"><i /> LIVE DATA</span></div>
                <div className="metric-grid">
                  {[
                    ['Total employees', stats?.total ?? '—', 'People in your directory', Users, 'purple'],
                    ['Active accounts', stats?.active ?? '—', 'Currently enabled', ShieldCheck, 'mint'],
                    ['Inactive accounts', stats?.inactive ?? '—', 'May need attention', Activity, 'amber'],
                    ['External workforce', stats?.contractors ?? '—', 'Contractors & interns', BriefcaseBusiness, 'pink']
                  ].map(([label, value, hint, Icon, color], index) => (
                    <motion.div className="metric-card" key={label} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * .07 }} whileHover={{ y: -4 }}>
                      <div className="metric-top"><span>{label}</span><div className={`metric-icon ${color}`}><Icon size={19} /></div></div><strong>{value}</strong><small>{hint}</small>
                    </motion.div>
                  ))}
                </div>
                <div className="overview-lower">
                  <div className="surface-card quick-card"><div className="card-heading"><div><h3>Quick actions</h3><p>Common tasks to keep things moving.</p></div><Sparkles size={18} /></div>
                    {auth.role==='admin' && <button className="quick-action" onClick={openAdd}><span className="quick-icon lavender"><Plus /></span><span><b>Add a new employee</b><small>Create a workforce identity profile</small></span><ChevronRight /></button>}
                    <button className="quick-action" onClick={exportCsv}><span className="quick-icon mint"><Download /></span><span><b>Export employee data</b><small>Download the current employee list</small></span><ChevronRight /></button>
                    <button className="quick-action" onClick={() => setTab('Analytics')}><span className="quick-icon peach"><ChartNoAxesCombined /></span><span><b>View workforce analytics</b><small>Explore trends and account status</small></span><ChevronRight /></button>
                  </div>
                  <div className="surface-card health-card"><div className="card-heading"><div><h3>Identity health</h3><p>Account status snapshot</p></div><span className="health-check"><ShieldCheck size={18} /></span></div><div className="health-summary"><div className="health-ring" style={{ '--active': `${stats?.total ? (stats.active / stats.total) * 100 : 0}%` }}><div><b>{stats?.total ?? 0}</b><small>Accounts</small></div></div><div className="health-legend"><div><i className="dot-active" /><span>Active accounts</span><b>{stats?.active ?? 0}</b></div><div><i className="dot-inactive" /><span>Inactive accounts</span><b>{stats?.inactive ?? 0}</b></div></div></div><button className="text-link" onClick={() => setTab('Analytics')}>View detailed analytics <ArrowUpRight size={15} /></button></div>
                </div>
                <div className="surface-card recent-card"><div className="card-heading"><div><h3>Recently listed employees</h3><p>Your latest employee records.</p></div><button className="button-outline" onClick={() => setTab('Employees')}>View directory <ArrowUpRight size={15} /></button></div><EmployeeTable rows={rows.slice(0, 5)} loading={loading} error={error} onEdit={openEdit} onDelete={setDeleting} compact /></div>
              </motion.div>
            )}

            {tab === 'Employees' && (
              <motion.div key="employees" className="page-stack" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: .25 }}>
                <PageTitle eyebrow="PEOPLE DIRECTORY" title="Employees" subtitle="Manage employee profiles, workforce details and account status." actions={<><button className="button-outline" onClick={exportCsv}><Download size={16} /> Export CSV</button><button className="button-primary" onClick={openAdd}><Plus size={17} /> Add employee</button></>} />
                <div className="directory-toolbar surface-card"><div className="directory-title"><div><h3>Employee directory</h3><p>{total} employee records in your workspace</p></div><span className="live-pill"><i /> SYNCED</span></div><div className="filter-row"><label className="filter-search"><Search size={16} /><input value={search} onChange={event => { setSearch(event.target.value); setPage(1); }} placeholder="Search name, email or ID..." /></label><label className="select-wrap"><SlidersHorizontal size={15} /><select value={dep} onChange={event => { setDep(event.target.value); setPage(1); }}>{departments.map(item => <option key={item}>{item}</option>)}</select></label><label className="select-wrap"><select value={status} onChange={event => { setStatus(event.target.value); setPage(1); }}><option value="all">All statuses</option><option value="active">Active</option><option value="inactive">Inactive</option></select><ChevronDown size={14} /></label></div>
                  {error ? <div className="empty-state"><Database /><b>Unable to load employees</b><span>{error}</span><button className="button-outline" onClick={load}><RefreshCw size={15} /> Try again</button></div> : <EmployeeTable rows={rows} loading={loading} error="" onEdit={openEdit} onDelete={setDeleting} canManage={auth.role==='admin'} />}
                  <div className="pagination"><span>Showing <b>{total ? (page - 1) * limit + 1 : 0}–{Math.min(page * limit, total)}</b> of <b>{total}</b> employees</span><div><button disabled={page <= 1} onClick={() => setPage(value => value - 1)}><ChevronLeft size={16} /></button><span>Page <b>{page}</b> of {pages}</span><button disabled={page >= pages} onClick={() => setPage(value => value + 1)}><ChevronRight size={16} /></button></div></div>
                </div>
              </motion.div>
            )}

            {tab === 'Analytics' && (
              <motion.div key="analytics" className="page-stack" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: .25 }}>
                <PageTitle eyebrow="INSIGHTS & REPORTING" title="Workforce analytics" subtitle="Understand your workforce composition and identity account health." actions={<button className="button-outline" onClick={load}><RefreshCw size={15} /> Refresh data</button>} />
                <div className="analytics-summary">
                  <div className="analytics-intro"><span className="analytics-icon"><ChartNoAxesCombined /></span><div><b>Workforce insights</b><small>Based on {stats?.total ?? 0} employee records in your directory</small></div></div>
                  <div className="analytics-kpi"><span>Total workforce</span><b>{stats?.total ?? 0}</b></div><div className="analytics-kpi"><span>Active rate</span><b>{stats?.total ? `${Math.round((stats.active / stats.total) * 100)}%` : '0%'}</b></div>
                </div>
                <div className="analytics-grid">
                  <div className="surface-card chart-card large-chart"><div className="card-heading"><div><h3>Employees by department</h3><p>Distribution of employee records across teams.</p></div><span className="chart-tag">DEPARTMENT</span></div><div className="chart-canvas"><ResponsiveContainer width="100%" height="100%"><BarChart data={stats?.departments || []} margin={{ top: 12, right: 8, left: -20, bottom: 4 }}><CartesianGrid stroke="var(--chart-grid)" vertical={false} strokeDasharray="4 5" /><XAxis dataKey="name" tick={{ fill: 'var(--muted)', fontSize: 12 }} axisLine={false} tickLine={false} /><YAxis allowDecimals={false} tick={{ fill: 'var(--muted)', fontSize: 11 }} axisLine={false} tickLine={false} /><Tooltip contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, color: 'var(--text)' }} /><Bar dataKey="value" radius={[7, 7, 0, 0]}>{(stats?.departments || []).map((item, index) => <Cell key={item.name} fill={palette[index % palette.length]} />)}</Bar></BarChart></ResponsiveContainer></div></div>
                  <div className="surface-card chart-card"><div className="card-heading"><div><h3>Account status</h3><p>Active vs inactive identities.</p></div><span className="chart-tag">STATUS</span></div><div className="status-chart-wrap"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={[{ name: 'Active', value: stats?.active || 0 }, { name: 'Inactive', value: stats?.inactive || 0 }]} dataKey="value" innerRadius={67} outerRadius={91} paddingAngle={4} stroke="none">{[0, 1].map(index => <Cell key={index} fill={index === 0 ? '#36B99A' : '#F2A95B'} />)}</Pie><Tooltip contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, color: 'var(--text)' }} /></PieChart></ResponsiveContainer><div className="status-chart-center"><b>{stats?.total ?? 0}</b><small>Accounts</small></div></div><div className="chart-legend"><span><i className="dot-active" /> Active <b>{stats?.active ?? 0}</b></span><span><i className="dot-inactive" /> Inactive <b>{stats?.inactive ?? 0}</b></span></div></div>
                  <div className="surface-card chart-card full-chart"><div className="card-heading"><div><h3>Department headcount</h3><p>Compare team sizes at a glance.</p></div><span className="chart-tag">TEAM SIZE</span></div><div className="chart-canvas short"><ResponsiveContainer width="100%" height="100%"><AreaChart data={stats?.departments || []} margin={{ top: 12, right: 12, left: -18, bottom: 0 }}><defs><linearGradient id="deptFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#7667E8" stopOpacity={.28} /><stop offset="100%" stopColor="#7667E8" stopOpacity={0} /></linearGradient></defs><CartesianGrid stroke="var(--chart-grid)" vertical={false} strokeDasharray="4 5" /><XAxis dataKey="name" tick={{ fill: 'var(--muted)', fontSize: 12 }} axisLine={false} tickLine={false} /><YAxis allowDecimals={false} tick={{ fill: 'var(--muted)', fontSize: 11 }} axisLine={false} tickLine={false} /><Tooltip contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, color: 'var(--text)' }} /><Area type="monotone" dataKey="value" stroke="#7667E8" strokeWidth={3} fill="url(#deptFill)" /></AreaChart></ResponsiveContainer></div></div>
                </div>
              </motion.div>
            )}

            {tab === 'Entitlements' && (
              <motion.div key="entitlements" className="page-stack" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: .25 }}>
                <PageTitle eyebrow="ACCESS GOVERNANCE" title="Entitlements" subtitle="Application roles and access items available in your directory." />
                <div className="surface-card entitlement-card"><div className="card-heading"><div><h3>Application entitlements</h3><p>{ents.length} access items configured</p></div><span className="live-pill"><i /> DIRECTORY DATA</span></div>{ents.length ? ents.map(item => <div className="entitlement-row" key={item.id}><span className="entitlement-icon"><KeyRound size={18} /></span><div className="entitlement-copy"><b>{item.name}</b><small>{item.description}</small></div><code>{item.id}</code><span className="type-chip">{item.type}</span></div>) : <div className="empty-state"><KeyRound /><b>No entitlements found</b><span>No access items are currently configured.</span></div>}</div>
              </motion.div>
            )}

            {tab === 'Admin' && auth.role === 'admin' && (
              <motion.div key="admin" className="page-stack" initial={{opacity:0,y:12}} animate={{opacity:1,y:0}} exit={{opacity:0,y:-8}}>
                <PageTitle eyebrow="ACCOUNT CONTROL" title="Admin approvals" subtitle="Review new registrations and manage workspace account access." actions={<button className="button-outline" onClick={loadAdminData}><RefreshCw size={15}/> Refresh</button>}/>
                <div className="admin-summary-grid"><div className="admin-summary-card"><span>Pending registrations</span><b>{adminData.registrations.filter(x=>x.status==='pending').length}</b><small>Waiting for your decision</small></div><div className="admin-summary-card"><span>Unread notifications</span><b>{adminData.unread}</b><small>Recent account activity</small></div></div>
                <div className="surface-card admin-panel"><div className="card-heading"><div><h3>New account requests</h3><p>Each registration is stored separately from employee records.</p></div><span className="live-pill"><i/> REGISTRATION QUEUE</span></div>
                  {adminLoading?<div className="empty-state"><RefreshCw className="spin-icon"/><b>Loading requests…</b></div>:adminData.registrations.filter(x=>x.status==='pending').length===0?<div className="empty-state"><ShieldCheck/><b>No pending registrations</b><span>New account requests will appear here.</span></div>:adminData.registrations.filter(x=>x.status==='pending').map(item=><div className="registration-row" key={item.id}><div className="registration-avatar">{item.full_name.slice(0,1).toUpperCase()}</div><div className="registration-details"><b>{item.full_name}</b><small>@{item.username} · {item.email}</small><small>Requested {new Date(item.created_at).toLocaleString()}</small></div><div className="registration-actions"><button className="button-outline" onClick={()=>reviewRegistration(item.id,'reject')}>Reject</button><button className="button-primary" onClick={()=>reviewRegistration(item.id,'approve')}><Check size={15}/> Approve</button></div></div>)}
                </div>
                <div className="surface-card admin-panel"><div className="card-heading"><div><h3>Notifications</h3><p>Registration and account review activity.</p></div><button className="button-outline" onClick={markNotificationsRead}>Mark all read</button></div>{adminData.notifications.length?adminData.notifications.map(item=><div className={`admin-notification ${item.is_read?'read':''}`} key={item.id}><span className="notification-dot"/><div><b>{item.title}</b><small>{item.details}</small><small>{new Date(item.created_at).toLocaleString()}</small></div></div>):<div className="empty-state"><Bell/><b>No notifications yet</b></div>}</div>
              </motion.div>
            )}
            {tab === 'Settings' && (
              <motion.div key="settings" className="page-stack" initial={{opacity:0,y:12}} animate={{opacity:1,y:0}} exit={{opacity:0,y:-8}}>
                <PageTitle eyebrow="ACCOUNT PREFERENCES" title="Account settings" subtitle="Update your Northstar sign-in password."/>
                <div className="surface-card settings-panel"><div className="card-heading"><div><h3>Change password</h3><p>Use your current password to set a new one.</p></div><KeyRound size={19}/></div><form className="password-change-form" onSubmit={changePassword}><label>Current password<input type="password" autoComplete="current-password" value={accountPassword.currentPassword} onChange={e=>setAccountPassword({...accountPassword,currentPassword:e.target.value})} required/></label><label>New password<input type="password" autoComplete="new-password" minLength={8} value={accountPassword.newPassword} onChange={e=>setAccountPassword({...accountPassword,newPassword:e.target.value})} required/></label><button className="button-primary">Update password</button></form></div>
                {auth.role==='admin'&&<div className="surface-card settings-panel api-token-panel"><div className="card-heading"><div><h3>SailPoint API tokens</h3><p>Create a Bearer token for the Northstar Web Services connector. Tokens are displayed only once.</p></div><KeyRound size={19}/></div><form className="password-change-form" onSubmit={createApiToken}><label>Token name<input value={apiTokenName} onChange={e=>setApiTokenName(e.target.value)} maxLength={80} required placeholder="SailPoint ISC"/></label><button className="button-primary" disabled={apiTokenBusy}>{apiTokenBusy?'Generating…':'Generate API token'}</button></form>{newApiToken&&<div className="new-token-reveal"><b>Copy your new token now</b><code>{newApiToken}</code><button className="button-outline" onClick={()=>{navigator.clipboard?.writeText(newApiToken);setToast('Token copied');}}><Copy size={14}/> Copy token</button><small>This full token will not be displayed again. Store it securely in SailPoint.</small></div>}<div className="api-token-list">{apiTokens.length?apiTokens.map(item=><div className="api-token-row" key={item.id}><div><b>{item.name}</b><small>{item.token_prefix}•••• · Created {new Date(item.created_at).toLocaleDateString()}</small><small>{item.revoked_at?'Revoked':item.last_used_at?'Last used '+new Date(item.last_used_at).toLocaleString():'Not used yet'}</small></div>{!item.revoked_at&&<button className="button-outline danger-button" onClick={()=>revokeApiToken(item.id)}>Revoke</button>}</div>):<div className="empty-state"><KeyRound/><b>No API tokens yet</b><span>Generate one for SailPoint ISC.</span></div>}</div></div>}

              </motion.div>
            )}
            {tab === 'Integrations' && (
              <motion.div key="integrations" className="page-stack" initial={{opacity:0,y:12}} animate={{opacity:1,y:0}} exit={{opacity:0,y:-8}}>
                <PageTitle eyebrow="CONNECTED SERVICES" title="Integrations" subtitle="Check the services currently powering this Northstar workspace." actions={<button className="button-outline" onClick={checkServiceHealth} disabled={healthLoading}><RefreshCw size={15}/> {healthLoading?'Checking…':'Test connection'}</button>}/>
                <div className="integration-grid"><div className="surface-card integration-card"><span className="integration-symbol"><Database/></span><div><h3>Neon PostgreSQL</h3><p>Employee directory and account data store.</p></div><span className={`integration-status ${serviceHealth?.status==='error'?'failed':'healthy'}`}><i/>{serviceHealth?.status==='error'?'Connection issue':serviceHealth?.status==='ok'?'Connected':'Ready to test'}</span>{serviceHealth?.status==='ok'&&<small>{serviceHealth.employees} employee records · {serviceHealth.database}</small>}{serviceHealth?.status==='error'&&<small>{serviceHealth.error}</small>}</div>
                <div className="surface-card integration-card"><span className="integration-symbol"><ShieldCheck/></span><div><h3>Northstar authentication</h3><p>Signed-in account and role-based access controls.</p></div><span className="integration-status healthy"><i/>Active</span><small>Signed in as {auth.username} · {auth.role} role</small></div></div>
              </motion.div>
            )}
            {tab === 'Activity log' && (
              <motion.div key="activity" className="page-stack" initial={{opacity:0,y:12}} animate={{opacity:1,y:0}} exit={{opacity:0,y:-8}}>
                <PageTitle eyebrow="WORKSPACE HISTORY" title="Activity log" subtitle="Recent account and workspace events." actions={<button className="button-outline" onClick={()=>auth.role==='admin'?setTab('Admin'):setToast('No additional activity is available for this account.')}><Bell size={15}/> View notifications</button>}/>
                <div className="surface-card activity-panel"><div className="card-heading"><div><h3>Recent activity</h3><p>Registration reviews and account events are available to administrators.</p></div><Activity size={19}/></div>{auth.role==='admin'?adminData.notifications.length?adminData.notifications.map(item=><div className="admin-notification" key={item.id}><span className="notification-dot"/><div><b>{item.title}</b><small>{item.details}</small><small>{new Date(item.created_at).toLocaleString()}</small></div></div>):<div className="empty-state"><Activity/><b>No activity recorded yet</b><span>New registration events will appear here.</span></div>:<div className="empty-state"><ShieldCheck/><b>Administrator access required</b><span>Ask an administrator to review workspace activity.</span></div>}</div>
              </motion.div>
            )}
            {!['Overview', 'Employees', 'Analytics', 'Entitlements', 'Admin', 'Settings', 'Integrations', 'Activity log'].includes(tab) && (
              <motion.div key={tab} className="page-stack" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}><PageTitle eyebrow="WORKSPACE" title={tab} subtitle="This workspace section is ready for a future enhancement." /><div className="surface-card coming-soon"><span><Sparkles size={25} /></span><h2>More workspace tools are coming</h2><p>Employee management, directory insights and entitlements are available now.</p><button className="button-primary" onClick={() => setTab('Overview')}>Back to overview</button></div></motion.div>
            )}
          </AnimatePresence>
          <footer className="app-footer"><span>© 2026 Northstar Identity Console</span><span><i /> All systems operational · Demo environment</span></footer>
        </section>
      </main>

      <AnimatePresence>
        {modal && (
          <motion.div className="modal-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={event => event.target === event.currentTarget && setModal(false)}>
            <motion.div className="employee-modal" initial={{ y: 18, opacity: 0, scale: .98 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ y: 12, opacity: 0, scale: .98 }}>
              <div className="modal-header"><div><span className="modal-eyebrow">IDENTITY PROFILE</span><h2>{edit ? 'Edit employee' : 'Add employee'}</h2><p>Enter the employee details below.</p></div><button className="icon-button" onClick={() => setModal(false)}><X /></button></div>
              <form onSubmit={save}><div className="form-section-label"><UserRound size={16} /> PERSONAL & WORK INFORMATION</div><div className="form-grid">
                {[
                  ['firstname', 'First name *'], ['lastname', 'Last name'], ['preferredName', 'Preferred name'], ['employeeId', 'Employee ID'], ['username', 'Username *'], ['email', 'Email address *'], ['department', 'Department *'], ['location', 'Location'], ['employeeType', 'Employment type'], ['company', 'Company'], ['status', 'Status'], ['description', 'Description']
                ].map(([key, label]) => <label key={key}>{label}{key === 'employeeType' ? <select value={form[key]} onChange={event => setForm({ ...form, [key]: event.target.value })}>{['Employee', 'FTE', 'Contractor', 'Intern'].map(value => <option key={value}>{value}</option>)}</select> : key === 'status' ? <select value={form[key]} onChange={event => setForm({ ...form, [key]: event.target.value })}><option value="active">Active</option><option value="inactive">Inactive</option></select> : <input required={['firstname', 'username', 'email', 'department'].includes(key)} type={key === 'email' ? 'email' : 'text'} value={form[key]} onChange={event => setForm({ ...form, [key]: event.target.value })} />}</label>)}
              </div><div className="modal-actions"><button type="button" className="button-outline" onClick={() => setModal(false)}>Cancel</button><button className="button-primary">{edit ? 'Save changes' : 'Create employee'}</button></div></form>
            </motion.div>
          </motion.div>
        )}
        {deleting && (
          <motion.div className="modal-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <motion.div className="delete-modal" initial={{ y: 14, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 10, opacity: 0 }}><div className="delete-icon"><Trash2 /></div><h2>Delete employee?</h2><p>Are you sure you want to delete <b>{deleting.firstname} {deleting.lastname}</b>? Only this employee record will be removed. This cannot be undone.</p><div className="modal-actions"><button className="button-outline" onClick={() => setDeleting(null)}>Cancel</button><button className="button-danger" onClick={remove}><Trash2 size={15} /> Delete employee</button></div></motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence>{toast && <motion.div className="toast-message" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }}><Check size={17} />{toast}</motion.div>}</AnimatePresence>
    </div>
  );
}


function LoginMascot({ look, sneaking }) {
  const px = look.x * 5;
  const py = look.y * 3;
  return <svg className={`login-mascot ${sneaking ? 'is-sneaking' : ''}`} viewBox="0 0 240 190" role="img" aria-label="A curious little fox watching the cursor">
    <defs><linearGradient id="foxFur" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#ffbd83"/><stop offset="1" stopColor="#e77b62"/></linearGradient><linearGradient id="foxCream" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#fff4df"/><stop offset="1" stopColor="#f4d9bd"/></linearGradient><filter id="foxShadow"><feGaussianBlur stdDeviation="5"/></filter></defs>
    <ellipse cx="120" cy="174" rx="76" ry="9" fill="#37285b" opacity=".13" filter="url(#foxShadow)"/>
    <g className="fox-body"><path d="M70 132 Q45 121 43 145 Q41 168 70 165 Q91 163 95 147" fill="#d96e5c"/><path d="M56 145 Q44 149 54 158 Q68 164 78 153" fill="#fff0d9"/><ellipse cx="120" cy="142" rx="54" ry="35" fill="url(#foxFur)"/><ellipse cx="120" cy="148" rx="29" ry="24" fill="url(#foxCream)"/><ellipse cx="91" cy="165" rx="18" ry="8" fill="#f5c29a"/><ellipse cx="149" cy="165" rx="18" ry="8" fill="#f5c29a"/></g>
    <g className="fox-head"><path d="M73 68 L65 20 Q88 29 101 51 Q120 43 139 51 Q154 29 176 20 L168 71 Q183 91 170 119 Q154 145 120 143 Q86 145 70 119 Q57 91 73 68Z" fill="url(#foxFur)" stroke="#d96e5c" strokeWidth="2"/><path d="M73 31 L88 58 L76 68Z" fill="#8f5360" opacity=".8"/><path d="M168 31 L153 58 L165 68Z" fill="#8f5360" opacity=".8"/><path d="M82 112 Q91 88 120 91 Q149 88 158 112 Q146 137 120 137 Q94 137 82 112Z" fill="url(#foxCream)"/>
      <g className="fox-eye" style={{transform:`translate(${px}px,${py}px)`}}><ellipse cx="98" cy="91" rx="10" ry="13" fill="#fff"/><ellipse cx="142" cy="91" rx="10" ry="13" fill="#fff"/><ellipse cx="100" cy="93" rx="5" ry="7" fill="#392d43"/><ellipse cx="144" cy="93" rx="5" ry="7" fill="#392d43"/><circle cx="102" cy="90" r="2" fill="#fff"/><circle cx="146" cy="90" r="2" fill="#fff"/></g>
      <path className="fox-lid" d="M86 91 Q98 75 110 91 Q98 101 86 91Z M130 91 Q142 75 154 91 Q142 101 130 91Z" fill="#d96e5c"/><path d="M113 111 Q120 105 127 111 Q120 119 113 111Z" fill="#593746"/><path d="M120 119 Q114 127 108 121 M120 119 Q126 127 132 121" fill="none" stroke="#9d5a59" strokeWidth="2" strokeLinecap="round"/><circle cx="84" cy="111" r="5" fill="#ef9b8b" opacity=".55"/><circle cx="156" cy="111" r="5" fill="#ef9b8b" opacity=".55"/>
      <path className="sneak-lid" d="M86 88 Q98 81 110 88 L110 98 Q98 102 86 98Z M130 88 Q142 81 154 88 L154 98 Q142 102 130 98Z" fill="#d96e5c"/>
    </g><path d="M89 165 Q120 174 151 165" fill="none" stroke="#c96b5c" strokeWidth="3" strokeLinecap="round" opacity=".5"/>
  </svg>;
}

function PageTitle({ eyebrow, title, subtitle, actions }) {
  return <div className="page-title-row"><div><div className="page-eyebrow">{eyebrow}</div><h1>{title}</h1><p>{subtitle}</p></div>{actions && <div className="page-title-actions">{actions}</div>}</div>;
}

function EmployeeTable({ rows, loading, error, onEdit, onDelete, compact = false, canManage = false }) {
  if (loading) return <div className="empty-state"><RefreshCw className="spin-icon" /><b>Loading employees...</b></div>;
  if (error) return <div className="empty-state"><Database /><b>Unable to load data</b><span>{error}</span></div>;
  if (!rows.length) return <div className="empty-state"><Users /><b>No employees found</b><span>Try changing your filters or add an employee.</span></div>;
  return <div className="table-scroll"><table className="employee-table"><thead><tr><th>EMPLOYEE</th><th>EMPLOYEE ID</th><th>DEPARTMENT</th>{!compact && <th>LOCATION</th>}<th>EMPLOYMENT</th><th>STATUS</th><th /></tr></thead><tbody>{rows.map(employee => <motion.tr layout key={employee.id}><td><div className="employee-cell"><div className="employee-initials">{`${employee.firstname?.[0] || ''}${employee.lastname?.[0] || ''}`.toUpperCase()}</div><span><b>{employee.firstname} {employee.lastname}</b><small>{employee.email}</small></span></div></td><td><code>{employee.employeeId || '—'}</code></td><td><span className="department-chip">{employee.department || 'Unassigned'}</span></td>{!compact && <td><span className="location-cell"><MapPin size={13} />{employee.location || '—'}</span></td>}<td>{employee.employeeType || '—'}</td><td><span className={`status-pill ${employee.status}`}><i />{employee.status}</span></td>{canManage && <td><div className="table-actions"><button title="Edit employee" onClick={() => onEdit(employee)}><Pencil size={15} /></button><button title="Delete employee" className="delete-action" onClick={() => onDelete(employee)}><Trash2 size={15} /></button></div></td>}</motion.tr>)}</tbody></table></div>;
}

export default App;
