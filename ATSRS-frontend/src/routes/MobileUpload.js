import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import './Upload.css';

const Upload = () => {
  const imageRef = useRef(null);
  const canvasRef = useRef(null);
  const navigate = useNavigate();
  const [streamStarted, setStreamStarted] = useState(false);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [captured, setCaptured] = useState(false);
  const [imageUrl, setImageUrl] = useState(null);
  const [violationDetected, setViolationDetected] = useState(false);

  //nst snapshotUrl = 'http://192.168.248.54:8080/shot.jpg'; // use /shot.jpg for snapshot capture


  
  const snapshotUrl = 'http://10.191.233.27:8080/shot.jpg';
  useEffect(() => {
    localStorage.setItem('vehicleId', 'MH16 BN 1111');
    localStorage.setItem('location', 'Zone A');
  }, []);

  const startCamera = () => {
    setStreamStarted(true);
  };

  const capturePhoto = async () => {
    try {
      const image = imageRef.current;
      const canvas = canvasRef.current;
      const ctx = canvas.getContext('2d');

      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      ctx.drawImage(image, 0, 0);

      setCaptured(true);
      setLoading(true);
      setViolationDetected(false);

      canvas.toBlob(async (blob) => {
        if (!blob) {
          setError('Failed to capture image.');
          return;
        }

        const formData = new FormData();
        formData.append('image', blob, 'sign.jpg');
        formData.append('vehicle', localStorage.getItem('vehicleId'));
        formData.append('location', localStorage.getItem('location'));

        const res = await fetch('http://localhost:5000/predictv2', {
          method: 'POST',
          body: formData
        });

        const data = await res.json();
        if (data.error) throw new Error(data.error);

        setResult(data);
        setImageUrl(URL.createObjectURL(blob));
        setLoading(false);

        if (data.is_violation) {
          setViolationDetected(true);
        }

      }, 'image/jpeg', 0.9);

    } catch (err) {
      setError(`Capture error: ${err.message}`);
      setLoading(false);
      retakePhoto();
    }
  };

  const retakePhoto = () => {
    setResult(null);
    setImageUrl(null);
    setError(null);
    setCaptured(false);
    setLoading(false);
    setViolationDetected(false);
  };

  return (
    <div className="upload-container">
      <header className="upload-header">
        <button className="back-button" onClick={() => navigate('/driver-dashboard')}>
          &larr; Back to Dashboard
        </button>
        <h1>Traffic Sign Recognition</h1>
      </header>

      <div className="camera-view">
        {!streamStarted ? (
          <button className="start-btn" onClick={startCamera}>Start Camera</button>
        ) : (
          <img
            ref={imageRef}
            src={`${snapshotUrl}?t=${Date.now()}`}
            alt="Live view"
            crossOrigin="anonymous"
            className={captured ? 'hidden' : ''}
            style={{ width: '100%', maxWidth: '500px', borderRadius: '8px' }}
          />
        )}
        <canvas ref={canvasRef} className={!captured ? 'hidden' : ''} />
      </div>

      <div className="controls">
        {streamStarted && !captured && (
          <button className="capture-btn" onClick={capturePhoto}>Capture Sign</button>
        )}
        {captured && (
          <button className="retake-btn" onClick={retakePhoto}>Retake</button>
        )}
      </div>

      <div className="results">
        {loading && <p className="loading">Processing image...</p>}
        {error && <p className="error">{error}</p>}

        {result && (
          <div className={`result-card ${violationDetected ? 'violation' : ''}`}>
            <h3>Prediction Result</h3>
            {violationDetected && <div className="violation-alert">⚠️ Violation Detected!</div>}
            <div className="result-grid">
              <div className="result-item"><span>Sign:</span> <strong>{result.sign_name}</strong></div>
              <div className="result-item"><span>Confidence:</span> <strong>{(result.confidence * 100).toFixed(2)}%</strong></div>
              <div className="result-item"><span>Severity:</span> <strong className={`severity-${result.severity?.toLowerCase()}`}>{result.severity || 'N/A'}</strong></div>
              <div className="result-item"><span>Vehicle:</span> <strong>{result.vehicle}</strong></div>
              <div className="result-item"><span>Location:</span> <strong>{result.location}</strong></div>
            </div>
            {imageUrl && <img src={imageUrl} alt="Captured sign" className="result-image" />}
          </div>
        )}
      </div>
    </div>
  );
};

export default Upload;
