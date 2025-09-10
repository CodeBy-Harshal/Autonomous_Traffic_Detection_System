import React, { useMemo, useState } from 'react';
import axios from 'axios';
import './DataUpload.css';

const API_BASE = 'http://localhost:5000';

function DataUpload() {
  const [vehicleId, setVehicleId] = useState('');
  const [location, setLocation] = useState('');
  const [speed, setSpeed] = useState('');
  const [image, setImage] = useState(null);
  const [video, setVideo] = useState(null);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [errMsg, setErrMsg] = useState('');

  const imagePreviewUrl = useMemo(() => {
    if (!image) return '';
    return URL.createObjectURL(image);
  }, [image]);

  // --- IMAGE UPLOAD ---
  const handleImageUpload = async () => {
    setErrMsg('');
    setResult(null);

    if (!image) return setErrMsg('⚠ Please choose an image file.');
    if (!vehicleId.trim()) return setErrMsg('⚠ Please enter a vehicle ID.');
    if (!location.trim()) return setErrMsg('⚠ Please enter a location.');

    const formData = new FormData();
    formData.append('image', image);
    formData.append('vehicle', vehicleId.trim());
    formData.append('location', location.trim());
    if (speed !== '') formData.append('simulated_speed', String(Number(speed) || 0));

    setLoading(true);
    try {
      const res = await axios.post(`${API_BASE}/predict`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setResult({ type: 'image', data: res.data });
    } catch (err) {
      console.error(err);
      setErrMsg(err.response?.data?.error || '❌ Image upload failed');
    } finally {
      setLoading(false);
    }
  };

  // --- VIDEO UPLOAD ---
  const handleVideoUpload = async () => {
    setErrMsg('');
    setResult(null);

    if (!video) return setErrMsg('⚠ Please choose a video file.');
    if (!vehicleId.trim()) return setErrMsg('⚠ Please enter a vehicle ID.');
    if (!location.trim()) return setErrMsg('⚠ Please enter a location.');

    const formData = new FormData();
    formData.append('video', video);
    formData.append('vehicle', vehicleId.trim());
    formData.append('location', location.trim());
    if (speed !== '') formData.append('simulated_speed', String(Number(speed) || 0));

    setLoading(true);
    try {
      const res = await axios.post(`${API_BASE}/process-video`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setResult({ type: 'video', data: res.data });
    } catch (err) {
      console.error(err);
      setErrMsg(
        err.response?.status === 404
          ? '❌ Video endpoint not found. Implement /process-video in the backend.'
          : (err.response?.data?.error || '❌ Video upload failed')
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="data-upload">
      <h1>📤 Upload Traffic Data</h1>

      {/* Vehicle Info Card */}
      <div className="card">
        <div className="field">
          <label>Vehicle ID</label>
          <input
            type="text"
            placeholder="e.g., MH12 AB 1234"
            value={vehicleId}
            onChange={e => setVehicleId(e.target.value)}
          />
        </div>

        <div className="field">
          <label>Location</label>
          <input
            type="text"
            placeholder="Type any location (e.g., Zone A, Main Gate...)"
            value={location}
            onChange={e => setLocation(e.target.value)}
          />
        </div>

        <div className="field">
          <label>
            Simulated Speed (km/h) <span className="hint">(optional)</span>
          </label>
          <input
            type="number"
            min="0"
            step="1"
            placeholder="e.g., 48"
            value={speed}
            onChange={e => setSpeed(e.target.value)}
          />
        </div>
      </div>

      {/* IMAGE UPLOAD */}
      <div className="card upload-section">
        <h3>🖼 Upload Traffic Sign Image</h3>
        <input
          type="file"
          accept="image/*"
          onChange={e => {
            const file = e.target.files?.[0] || null;
            setImage(file);
            setVideo(null);
            setResult(null);
            setErrMsg('');
          }}
        />
        {imagePreviewUrl && (
          <div className="preview">
            <img src={imagePreviewUrl} alt="preview" />
          </div>
        )}
        <button onClick={handleImageUpload} disabled={loading || !image}>
          {loading ? 'Processing...' : 'Upload & Predict'}
        </button>
      </div>

      {/* VIDEO UPLOAD 
      <div className="card upload-section">
        <h3>🎥 Upload Dashcam Video</h3>
        <input
          type="file"
          accept="video/*"
          onChange={e => {
            const file = e.target.files?.[0] || null;
            setVideo(file);
            setImage(null);
            setResult(null);
            setErrMsg('');
          }}
        />
        <button onClick={handleVideoUpload} disabled={loading || !video}>
          {loading ? 'Analyzing...' : 'Upload & Analyze'}
        </button>
        <div className="hint small">(Requires backend route <code>/process-video</code>.)</div>
      </div> */}

      {/* ERROR */}
      {errMsg && <div className="error-banner">{errMsg}</div>}

      {/* RESULT */}
      {result && (
        <div className="card result-section">
          {result.type === 'image' ? (
            <>
              <p><strong>Prediction:</strong> {result.data.sign_name} (ID: {result.data.prediction})</p>
              {typeof result.data.confidence !== 'undefined' && (
                <p><strong>Confidence:</strong> {(result.data.confidence * 100).toFixed(1)}%</p>
              )}
              <p><strong>Vehicle:</strong> {result.data.vehicle}</p>
              <p><strong>Location:</strong> {result.data.location}</p>
              <p><strong>Speed:</strong> {result.data.speed ?? 0} km/h</p>

              {result.data.violation && (
                <div className="violation-box">
                  <h4>🚨 Violation Logged</h4>
                  <p><strong>Type:</strong> {result.data.violation.violation_type}</p>
                  <p><strong>Severity:</strong> {result.data.violation.severity}</p>
                  <p><strong>At:</strong> {new Date(result.data.violation.timestamp).toLocaleString()}</p>
                </div>
              )}
            </>
          ) : (
            <>
              <p><strong>Vehicle:</strong> {result.data.vehicle}</p>
              <p><strong>Location:</strong> {result.data.location}</p>
              <p><strong>Frames Processed:</strong> {result.data.frames_processed}</p>
              <p><strong>Violations Logged:</strong> {result.data.violations_logged}</p>
            </>
          )}
        </div>
      )}
    </div>
  );
}

export default DataUpload;
