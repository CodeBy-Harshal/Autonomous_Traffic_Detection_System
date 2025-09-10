import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import DataUpload from './routes/DataUpload';
import AdminPage from './routes/AnalyticsDashboard';
import DriverDashboard from './routes/DriverDashboard';
import Upload from './routes/MobileUpload';

function App() {
  return (
    <Router>
      <Routes>
        <Route path="/upload" element={<Upload />} />
        <Route path="/data-upload" element={<DataUpload />} />
        <Route path="/driver-dashboard" element={<DriverDashboard />} />
        <Route path="/admin" element={<AdminPage />} />
        <Route path="*" element={<Navigate to="/driver-dashboard" />} />
      </Routes>
    </Router>
  );
}

export default App;