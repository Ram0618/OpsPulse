import { useState, useCallback } from 'react';
import Login from './pages/Login.jsx';
import Workspace from './layout/Workspace.jsx';
import './styles/app.css';
export default function App() {
  const [token, setToken] = useState(
    () =>
      (typeof window !== 'undefined' && window.sessionStorage.getItem('opspulse.session')) || '',
  );
  const logout = useCallback(() => {
    sessionStorage.removeItem('opspulse.session');
    setToken('');
  }, []);
  function login(value) {
    sessionStorage.setItem('opspulse.session', value);
    setToken(value);
  }
  return token ? <Workspace token={token} onLogout={logout} /> : <Login onLogin={login} />;
}
