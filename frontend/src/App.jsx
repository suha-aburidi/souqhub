
import { useEffect, useState } from "react";
import "./App.css";

function App() {
  const [message, setMessage] = useState("Connecting to backend...");

  useEffect(() => {
    fetch("http://localhost:5000/api/health")
      .then((response) => {
        if (!response.ok) {
          throw new Error("Backend request failed");
        }
        return response.json();
      })
      .then((data) => {
        setMessage(`${data.service} - ${data.status}`);
      })
      .catch(() => {
        setMessage("Failed to connect to backend");
      });
  }, []);

  return (
    <div className="app">
      <h1>SouqHub Marketplace</h1>
      <h2>Multi-Tenant eCommerce Platform</h2>
      <p>Backend Connection:</p>
      <strong>{message}</strong>
    </div>
  );
}

export default App;
