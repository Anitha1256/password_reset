import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import './index.css';


import App from './App.jsx';
import PasswordResetFlow from './components/PasswordResetFlow.jsx';

ReactDOM.createRoot(document.getElementById('root')).render(
  <BrowserRouter>
    <Routes>
      <Route path="/" element={<App />} />
      <Route path="/reset-password" element={<PasswordResetFlow />} />
      <Route path="/forgot-password" element={<PasswordResetFlow />} />
    </Routes>
  </BrowserRouter>
);
