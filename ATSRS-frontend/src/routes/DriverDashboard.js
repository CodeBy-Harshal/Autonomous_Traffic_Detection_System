import React, { useEffect, useState, useRef } from 'react';
import axios from 'axios';
import { CircularProgressbar, buildStyles } from 'react-circular-progressbar';
import 'react-circular-progressbar/dist/styles.css';
import './DriverDashboard.css';

// ===== Import Sounds =====
import signSound from './sounds/sign.mp3';
import violationSound from './sounds/violation.mp3';

// ===== SVG Icons =====
const CarIcon = () => (
  <svg viewBox="0 0 24 24" width="30" height="30">
    <path fill="currentColor" d="M18.9,5.5C18.7,5.2 18.3,5 17.9,5H6.1C5.7,5 5.3,5.2 5.1,5.5L3,9V20C3,20.6 3.4,21 4,21H5C5.6,21 6,20.6 6,20V19H18V20C18,20.6 18.4,21 19,21H20C20.6,21 21,20.6 21,20V9L18.9,5.5M6.5,15C5.7,15 5,14.3 5,13.5C5,12.7 5.7,12 6.5,12C7.3,12 8,12.7 8,13.5C8,14.3 7.3,15 6.5,15M17.5,15C16.7,15 16,14.3 16,13.5C16,12.7 16.7,12 17.5,12C18.3,12 19,12.7 19,13.5C19,14.3 18.3,15 17.5,15M5,10L6.5,6.5H17.5L19,10H5Z" />
  </svg>
);

const WarningIcon = () => (
  <svg viewBox="0 0 24 24" width="20" height="20">
    <path fill="currentColor" d="M13,14H11V10H13M13,18H11V16H13M1,21H23L12,2L1,21Z" />
  </svg>
);

const CheckIcon = () => (
  <svg viewBox="0 0 24 24" width="20" height="20">
    <path fill="currentColor" d="M21,7L9,19L3.5,13.5L4.91,12.09L9,16.17L19.59,5.59L21,7Z" />
  </svg>
);

const StopSignIcon = () => (
  <svg viewBox="0 0 24 24" width="32" height="32">
    <path fill="currentColor" d="M12,2C13.1,2 14,2.9 14,4V9C14,10.1 13.1,11 12,11H4C2.9,11 2,10.1 2,9V4C2,2.9 2.9,2 4,2H12M4,4V9H12V4H4M17,13C18.1,13 19,13.9 19,15V20C19,21.1 18.1,22 17,22H9C7.9,22 7,21.1 7,20V15C7,13.9 7.9,13 9,13H17M9,15V20H17V15H9Z" />
  </svg>
);

const NoEntryIcon = () => (
  <svg viewBox="0 0 24 24" width="32" height="32">
    <circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" strokeWidth="2"/>
    <line x1="4" y1="12" x2="20" y2="12" stroke="currentColor" strokeWidth="2"/>
  </svg>
);

// Generic Speed Limit Icon (with number)
const SpeedLimitIcon = ({ limit }) => (
  <div className="speed-limit-icon">
    <svg viewBox="0 0 100 100" width="40" height="40">
      <circle cx="50" cy="50" r="45" fill="white" stroke="red" strokeWidth="6"/>
      <text x="50%" y="55%" textAnchor="middle" fontSize="28" fontWeight="bold" fill="black">
        {limit}
      </text>
    </svg>
  </div>
);

const KeepLeftIcon = () => (
  <svg viewBox="0 0 24 24" width="32" height="32" style={{ transform: 'rotate(-90deg)' }}>
    <path fill="currentColor" d="M21,12L14,5V9H7V15H14V19L21,12Z" />
  </svg>
);

const YieldIcon = () => (
  <svg viewBox="0 0 24 24" width="32" height="32">
    <path fill="currentColor" d="M13,10H20L12,22L4,10H11V3H13V10Z" />
  </svg>
);

const PedestrianIcon = () => (
  <svg viewBox="0 0 24 24" width="32" height="32">
    <path fill="currentColor" d="M10,12L8,14V13H4V15H8L10,17V20H12V17L13,16V20H15V16L14,15H15A2,2 0 0,0 17,13V10A2,2 0 0,0 15,8H12V10H15V12H12V6H10V12M12,4H14V2H12V4M14,8V6H12V8H14Z" />
  </svg>
);

// Speed limits map
const speedLimits = {
  0: 20, 1: 30, 2: 50, 3: 60, 4: 70,
  5: 80, 7: 100, 8: 120
};

function DriverDashboard() {
  const vehicleId = 'MH16 BN 1111';
  const [score, setScore] = useState(null);
  const [violations, setViolations] = useState(null);
  const [latestSign, setLatestSign] = useState(null);
  const [last3Signs, setLast3Signs] = useState([]);
  const [isThreat, setIsThreat] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [upcomingSign, setUpcomingSign] = useState(null);
  const [blink, setBlink] = useState(false);

  // audio refs
  const signAudio = useRef(null);
  const violationAudio = useRef(null);

  useEffect(() => {
    signAudio.current = new Audio(signSound);
    violationAudio.current = new Audio(violationSound);

    // 🔑 Unlock audio after first user interaction
    const unlockAudio = () => {
      [signAudio.current, violationAudio.current].forEach(audio => {
        if (audio) {
          audio.play().catch(() => {});
          audio.pause();
          audio.currentTime = 0;
        }
      });
      document.removeEventListener("click", unlockAudio);
    };

    document.addEventListener("click", unlockAudio);
  }, []);

  useEffect(() => {
    fetchDriverStats();
    fetchUpcomingSign();
    const interval = setInterval(() => {
      fetchDriverStats();
      fetchUpcomingSign();
    }, 5000);
    return () => clearInterval(interval);
  }, []);

  // 🔑 Add refs to remember last played events
  const lastViolationId = useRef(null);
  const lastUpcomingSign = useRef(null);

  const fetchDriverStats = async () => {
    setIsLoading(true);
    try {
      const [scoreRes, violationRes] = await Promise.all([
        axios.get(`http://localhost:5000/score/${vehicleId}`),
        axios.get(`http://localhost:5000/violations`)
      ]);
      
      setScore(scoreRes.data.score);
      setViolations(scoreRes.data.violation_count);

      const vehicleViolations = violationRes.data
        .filter(v => v.vehicle_id === vehicleId)
        .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
        .slice(0, 3);

      // ✅ Play sound only if new violation detected
      if (vehicleViolations[0] && vehicleViolations[0].id !== lastViolationId.current) {
        violationAudio.current?.play();
        lastViolationId.current = vehicleViolations[0].id;
      }

      setLast3Signs(vehicleViolations);
      setLatestSign(vehicleViolations[0]?.sign_name || null);
      setIsThreat(vehicleViolations.length > 0);
    } catch (err) {
      console.error('Failed to load driver data:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const fetchUpcomingSign = async () => {
    try {
      const res = await axios.get(`http://localhost:5000/alerts/${vehicleId}`);
      if (res.data && res.data.length > 0) {
        const newSign = res.data[0].sign_name;
        if (newSign !== lastUpcomingSign.current) {
          setUpcomingSign(newSign);
          setBlink(true);
          signAudio.current?.play();
          lastUpcomingSign.current = newSign;

          // Auto clear after 10s
          setTimeout(() => {
            setUpcomingSign(null);
            setBlink(false);
          }, 10000);
        }
      }
    } catch (err) {
      console.error("Failed to fetch upcoming sign:", err);
    }
  };

  const getScoreColor = (score) => {
    if (score >= 80) return '#00e676';
    if (score >= 60) return '#ffc400';
    return '#ff3d00';
  };

  // Render icons dynamically
  const renderSignIcon = (signName) => {
    if (!signName) return null;
    if (signName === 'Stop') return <StopSignIcon />;
    if (signName.toLowerCase() === 'no entry') return <NoEntryIcon />;

    if (signName.startsWith('Speed')) {
      const match = signName.match(/\d+/);
      const limit = match ? parseInt(match[0], 10) : null;
      return <SpeedLimitIcon limit={limit || "--"} />;
    }

    if (signName === 'Keep Left') return <KeepLeftIcon />;
    if (signName === 'Yield') return <YieldIcon />;
    if (signName === 'Pedestrian Crossing') return <PedestrianIcon />;

    return null;
  };

  return (
    <div className={`driver-dashboard ${isThreat ? 'threat-mode' : ''}`}>
      {/* Header */}
      <div className="header">
        <div className="vehicle-info">
          <div className="vehicle-icon"><CarIcon /></div>
          <div className="vehicle-id">
            <span className="label">VEHICLE ID</span>
            <h2>{vehicleId}</h2>
          </div>
        </div>
        
        <div className="status-indicator">
          {isThreat ? (
            <div className="alert-pulse">
              <WarningIcon />
              <span>VIOLATION DETECTED</span>
            </div>
          ) : (
            <div className="status-safe">
              <CheckIcon />
              <span>ALL CLEAR</span>
            </div>
          )}
        </div>
      </div>

      {/* Metrics grid */}
      <div className="metrics-grid">
        {/* Safety Score */}
        <div className="metric-card gauge-card">
          <h3>SAFETY SCORE</h3>
          <div className="gauge-container">
            <CircularProgressbar
              value={score || 0}
              text={score !== null ? `${score}` : "--"}
              strokeWidth={10}
              styles={buildStyles({
                pathColor: getScoreColor(score || 0),
                textColor: '#ffffff',
                trailColor: 'rgba(255, 255, 255, 0.1)',
                textSize: '32px'
              })}
            />
            <div className="gauge-label">/ 100</div>
          </div>
        </div>

        {/* Violations Count */}
        <div className="metric-card">
          <h3>TOTAL VIOLATIONS</h3>
          <div className="violation-count">
            {violations !== null ? (
              <span className="count">{violations}</span>
            ) : <span>--</span>}
          </div>
          <div className="trend-indicator">
            {violations > 0 ? (
              <span className="trend-up">↑ 12% from last week</span>
            ) : (
              <span className="trend-neutral">No recent violations</span>
            )}
          </div>
        </div>

        {/* Latest Violation */}
        <div className="metric-card latest-violation">
          <h3>LATEST VIOLATION</h3>
          {latestSign ? (
            <div className="violation-detail">
              <div className="sign-preview blinking-icon">
                {renderSignIcon(latestSign)}
              </div>
              <div className="sign-info">
                <span className="sign-name">{latestSign}</span>
                <span className="timestamp">2 minutes ago</span>
              </div>
            </div>
          ) : (
            <div className="no-violation"><span>No violations detected</span></div>
          )}
        </div>

        {/* Recent Violations */}
        <div className="metric-card recent-violations">
          <h3>RECENT VIOLATIONS</h3>
          <div className="violations-list">
            {last3Signs.length > 0 ? (
              last3Signs.map((v, i) => (
                <div key={i} className="violation-item">
                  <div className="sign-icon blinking-icon">{renderSignIcon(v.sign_name)}</div>
                  <div className="violation-info">
                    <span className="sign-name">{v.sign_name}</span>
                    <span className="violation-time">
                      {new Date(v.timestamp).toLocaleTimeString()}
                    </span>
                  </div>
                </div>
              ))
            ) : (
              <div className="no-violations"><span>No recent violations</span></div>
            )}
          </div>
        </div>
      </div>

      {/* Upcoming Sign */}
      <div className="upcoming-sign-box">
        <h3>UPCOMING TRAFFIC SIGN</h3>
        {upcomingSign ? (
          <div className={`upcoming-sign-alert ${blink ? 'blinking' : ''}`}>
            🚦 This sign is ahead: <strong>{upcomingSign}</strong>
          </div>
        ) : (
          <div className="upcoming-sign-alert">No upcoming sign detected</div>
        )}
      </div>

      {/* Safety Tip Box */}
      <div className="dashboard-card safety-tip-box">
        <h3 className="card-title">Driver’s Tip of the Day</h3>
        <p className="safety-quote">
          "Stay alert, stay alive — speeding might save you minutes, but safe driving saves lives."
        </p>
      </div>

      {/* Loading overlay */}
      {isLoading && (
        <div className="loading-overlay">
          <div className="loading-spinner"></div>
          <span>Updating data...</span>
        </div>
      )}
    </div>
  );
}

export default DriverDashboard;
