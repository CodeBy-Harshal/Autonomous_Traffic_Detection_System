import React, { useState, useEffect } from 'react';
import axios from 'axios';
import {
  BarChart, LineChart, PieChart, Bar, Line, Pie,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend,
  ResponsiveContainer, Cell
} from 'recharts';
import DatePicker from 'react-datepicker';
import 'react-datepicker/dist/react-datepicker.css';
import './AnalyticsDashboard.css';

const COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042', '#8884D8'];

const SIGN_OPTIONS = [
  { id: 14, name: 'Stop' },
  { id: 17, name: 'No Entry' },
  { id: 39, name: 'Keep Left' },
  { id: 1, name: 'Speed Limit 50' },
];

const LOCATION_OPTIONS = [
  'Zone A', 'Main Gate', 'Sector 10', 'Gate 2', 'DemoLocation'
];

function AnalyticsDashboard() {
  const [timeRange, setTimeRange] = useState('week');
  const [startDate, setStartDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 7);
    return d;
  });
  const [endDate, setEndDate] = useState(new Date());

  const [location, setLocation] = useState('');
  const [signId, setSignId] = useState('');

  const [data, setData] = useState({
    violationsByDay: [],
    signDistribution: [],
    locationHotspots: [],
    timePatterns: [],
    riskyDrivers: []
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    const fetchAnalytics = async () => {
      setLoading(true);
      setError(null);

      try {
        const res = await axios.get(`http://localhost:5000/analytics`, {
          params: {
            start: startDate.toISOString(),
            end: endDate.toISOString(),
            location: location || undefined,
            sign_id: signId || undefined,
          }
        });

        setData({
          violationsByDay: res.data.violationsByDay || [],
          signDistribution: (res.data.signDistribution || []).filter(x => x.count > 0),
          locationHotspots: res.data.locationHotspots || [],
          timePatterns: res.data.timePatterns || [],
          riskyDrivers: res.data.riskyDrivers || []
        });
      } catch (err) {
        console.error("Failed to fetch analytics:", err);
        setError(err.response?.data?.error || 'Failed to fetch analytics');
      } finally {
        setLoading(false);
      }
    };

    fetchAnalytics();
  }, [startDate, endDate, location, signId]);

  return (
    <div className="analytics-dashboard">
      <div className="dashboard-header">
        <h2>📊 Government Analytics Dashboard</h2>

        <div className="filters">
          <div className="range-buttons">
            <button onClick={() => {
              setTimeRange('day');
              setStartDate(new Date(Date.now() - 24 * 60 * 60 * 1000));
              setEndDate(new Date());
            }}>Last 24h</button>
            <button onClick={() => {
              setTimeRange('week');
              const d = new Date();
              d.setDate(d.getDate() - 7);
              setStartDate(d);
              setEndDate(new Date());
            }}>Last 7 Days</button>
            <button onClick={() => {
              setTimeRange('month');
              const d = new Date();
              d.setDate(d.getDate() - 30);
              setStartDate(d);
              setEndDate(new Date());
            }}>Last 30 Days</button>
          </div>

          <div className="dropdowns">
            <label>
              Location:
              <select value={location} onChange={e => setLocation(e.target.value)}>
                <option value="">All</option>
                {LOCATION_OPTIONS.map(loc => (
                  <option key={loc} value={loc}>{loc}</option>
                ))}
              </select>
            </label>

            <label>
              Sign:
              <select value={signId} onChange={e => setSignId(e.target.value)}>
                <option value="">All</option>
                {SIGN_OPTIONS.map(sign => (
                  <option key={sign.id} value={sign.id}>{sign.name}</option>
                ))}
              </select>
            </label>
          </div>

          <div className="date-range-picker">
            <DatePicker
              selected={startDate}
              onChange={date => setStartDate(date)}
              selectsStart
              startDate={startDate}
              endDate={endDate}
            />
            <span>to</span>
            <DatePicker
              selected={endDate}
              onChange={date => setEndDate(date)}
              selectsEnd
              startDate={startDate}
              endDate={endDate}
              minDate={startDate}
            />
          </div>
        </div>
      </div>

      {error && <div className="error-message">{error}</div>}

      {loading ? (
        <div className="loading-indicator">Loading data...</div>
      ) : (
        <div className="dashboard-grid">
          {/* Violations Trend */}
          <div className="chart-card">
            <h3>📈 Violations Trend</h3>
            {data.violationsByDay.length > 0 ? (
              <ResponsiveContainer width="100%" height={300}>
                <LineChart data={data.violationsByDay}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="day" />
                  <YAxis />
                  <Tooltip />
                  <Legend />
                  <Line type="monotone" dataKey="violations" stroke="#8884d8" activeDot={{ r: 6 }} />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <p>No data available for selected range.</p>
            )}
          </div>

          {/* Sign Distribution */}
          <div className="chart-card">
            <h3>🚦 Sign Distribution</h3>
            {data.signDistribution.length > 0 ? (
              <ResponsiveContainer width="100%" height={300}>
                <PieChart>
                  <Pie
                    data={data.signDistribution}
                    dataKey="count"
                    nameKey="sign"
                    cx="50%"
                    cy="50%"
                    outerRadius={80}
                    fill="#8884d8"
                    label
                  >
                    {data.signDistribution.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <p>No sign data available.</p>
            )}
          </div>

          {/* Location Hotspots */}
          <div className="chart-card">
            <h3>📍 Top Violation Zones</h3>
            {data.locationHotspots.length > 0 ? (
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={data.locationHotspots}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="location" />
                  <YAxis />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="violations" fill="#82ca9d" />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <p>No location hotspot data available.</p>
            )}
          </div>

          {/* Time Patterns */}
          <div className="chart-card">
            <h3>⏰ Time-of-Day Patterns</h3>
            {data.timePatterns.length > 0 ? (
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={data.timePatterns}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="hour" />
                  <YAxis />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="violations" fill="#ffc658" />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <p>No time pattern data available.</p>
            )}
          </div>

          {/* Risky Drivers */}
          <div className="chart-card">
            <h3>🚨 Top Risky Drivers</h3>
            {data.riskyDrivers.length > 0 ? (
              <div className="drivers-list">
                {data.riskyDrivers.map((driver, idx) => (
                  <div key={driver.vehicle_id} className="driver-item">
                    <span className="rank">{idx + 1}</span>
                    <span className="vehicle-id">{driver.vehicle_id}</span>
                    <span className="violations-count">{driver.count} violations</span>
                  </div>
                ))}
              </div>
            ) : (
              <p>No risky drivers found.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default AnalyticsDashboard;
