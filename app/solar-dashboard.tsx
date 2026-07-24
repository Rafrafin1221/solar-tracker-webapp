"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import Image from "next/image";

type CurrentWeather = {
  temperature_2m: number;
  relative_humidity_2m: number;
  cloud_cover: number;
  wind_speed_10m: number;
};

type ForecastResponse = {
  latitude: number;
  longitude: number;
  timezone: string;
  current: CurrentWeather;
  hourly: {
    time: string[];
    shortwave_radiation: number[];
    direct_normal_irradiance: number[];
    diffuse_radiation: number[];
  };
};

type DailySolar = {
  date: string;
  ghi: number;
  dni: number;
  dhi: number;
  fixedEnergy: number;
  trackingEnergy: number;
};

const FENI = { latitude: 22.80029, longitude: 91.35819 };
const TRACKER_GAIN = 1.11102;
const SYSTEM_KWP = 150;
const PERFORMANCE_RATIO = 0.8;

const outcomeCards = [
  { value: "35,040", label: "15-minute records", note: "Complete calendar year 2018" },
  { value: "201.22 MWh", label: "Fixed-array energy", note: "23° tilt, south facing" },
  { value: "223.56 MWh", label: "Practical tracker energy", note: "150 kWp modeled system" },
  { value: "+11.10%", label: "Annual energy gain", note: "Practical tracker vs fixed" },
];

const mlMetrics = [
  { label: "Tilt MAE", value: "0.050°", width: "98%" },
  { label: "Azimuth circular MAE", value: "1.064°", width: "89%" },
  { label: "Power MAE", value: "0.918 kW", width: "91%" },
  { label: "Power R²", value: "0.9982", width: "99.82%" },
];

function groupDailySolar(data: ForecastResponse): DailySolar[] {
  const days = new Map<string, { ghi: number; dni: number; dhi: number }>();

  data.hourly.time.forEach((timestamp, index) => {
    const day = timestamp.slice(0, 10);
    const item = days.get(day) ?? { ghi: 0, dni: 0, dhi: 0 };
    // Open-Meteo hourly radiation is W/m². Summing hourly means and dividing
    // by 1000 gives the approximate daily irradiation in kWh/m².
    item.ghi += Math.max(0, data.hourly.shortwave_radiation[index] ?? 0) / 1000;
    item.dni += Math.max(0, data.hourly.direct_normal_irradiance[index] ?? 0) / 1000;
    item.dhi += Math.max(0, data.hourly.diffuse_radiation[index] ?? 0) / 1000;
    days.set(day, item);
  });

  return Array.from(days.entries()).map(([date, solar]) => ({
    date,
    ...solar,
    // This is intentionally a screening estimate, not the thesis PVLib model.
    fixedEnergy: solar.ghi * SYSTEM_KWP * PERFORMANCE_RATIO,
    trackingEnergy: solar.ghi * SYSTEM_KWP * PERFORMANCE_RATIO * TRACKER_GAIN,
  }));
}

function prettyDate(value: string) {
  return new Intl.DateTimeFormat("en", { weekday: "short", day: "numeric", month: "short" })
    .format(new Date(`${value}T12:00:00`));
}

export default function SolarDashboard() {
  const [latitude, setLatitude] = useState(String(FENI.latitude));
  const [longitude, setLongitude] = useState(String(FENI.longitude));
  const [activeLocation, setActiveLocation] = useState(FENI);
  const [forecast, setForecast] = useState<ForecastResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function loadWeather(lat: number, lon: number) {
    setLoading(true);
    setError("");
    try {
      const parameters = new URLSearchParams({
        latitude: String(lat),
        longitude: String(lon),
        current: "temperature_2m,relative_humidity_2m,cloud_cover,wind_speed_10m",
        hourly: "shortwave_radiation,direct_normal_irradiance,diffuse_radiation",
        forecast_days: "7",
        timezone: "auto",
      });
      const response = await fetch(`https://api.open-meteo.com/v1/forecast?${parameters}`);
      if (!response.ok) throw new Error("The weather service did not return data.");
      const result = (await response.json()) as ForecastResponse;
      setForecast(result);
      setActiveLocation({ latitude: lat, longitude: lon });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to load weather data.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    // The first client render loads the public forecast for the study station.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadWeather(FENI.latitude, FENI.longitude);
  }, []);

  function submitCoordinates(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const lat = Number(latitude);
    const lon = Number(longitude);
    if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lon) || lon < -180 || lon > 180) {
      setError("Enter a latitude from −90 to 90 and longitude from −180 to 180.");
      return;
    }
    loadWeather(lat, lon);
  }

  function useMyLocation() {
    if (!navigator.geolocation) {
      setError("Location access is not supported by this browser.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const lat = Number(coords.latitude.toFixed(5));
        const lon = Number(coords.longitude.toFixed(5));
        setLatitude(String(lat));
        setLongitude(String(lon));
        loadWeather(lat, lon);
      },
      () => setError("Location permission was not granted."),
    );
  }

  const daily = useMemo(() => (forecast ? groupDailySolar(forecast) : []), [forecast]);
  const maxGhi = Math.max(...daily.map((day) => day.ghi), 1);
  const weeklyFixed = daily.reduce((sum, day) => sum + day.fixedEnergy, 0);
  const weeklyTracker = daily.reduce((sum, day) => sum + day.trackingEnergy, 0);
  const mapUrl = `https://www.openstreetmap.org/export/embed.html?bbox=${activeLocation.longitude - 0.08}%2C${activeLocation.latitude - 0.055}%2C${activeLocation.longitude + 0.08}%2C${activeLocation.latitude + 0.055}&layer=mapnik&marker=${activeLocation.latitude}%2C${activeLocation.longitude}`;

  return (
    <main>
      <header className="site-header">
        <a className="brand" href="#top" aria-label="Solar tracker dashboard home">
          <span className="brand-mark">ST</span>
          <span>SolarTrack <em>Research</em></span>
        </a>
        <nav aria-label="Main navigation">
          <a href="#outcomes">Outcomes</a>
          <a href="#explorer">Location explorer</a>
          <a href="#evidence">Evidence</a>
          <a className="nav-report" href="/reports/solar-tracker-report.pdf" download>Download report</a>
        </nav>
      </header>

      <section className="hero" id="top">
        <div className="hero-copy">
          <p className="eyebrow"><span /> Hybrid measured-and-modeled study · Feni, Bangladesh</p>
          <h1>Real solar data.<br /><strong>Smarter tracking.</strong></h1>
          <p className="hero-summary">
            One full year of World Bank/ESMAP ground measurements combined with
            PVLib simulation and machine learning to assess a 150 kWp dual-axis
            photovoltaic system.
          </p>
          <div className="hero-actions">
            <a className="button primary" href="#explorer">Explore any location <span>→</span></a>
            <a className="button secondary" href="#evidence">View research evidence</a>
          </div>
          <div className="source-line">
            <span>MEASURED</span> GHI · DNI · DHI · Temperature · Wind &nbsp; / &nbsp;
            <span>MODELED</span> Tracker angles · POA · PV output
          </div>
        </div>
        <div className="hero-visual" aria-label="Study result summary">
          <div className="sun-orbit"><span className="sun" /></div>
          <div className="panel panel-one" />
          <div className="panel panel-two" />
          <div className="panel panel-three" />
          <div className="gain-card">
            <small>VERIFIED ANNUAL GAIN</small>
            <b>+11.10%</b>
            <span>Practical dual-axis vs fixed array</span>
          </div>
          <div className="location-chip">22.80029° N<br /><b>Feni Station BDFE2</b></div>
        </div>
      </section>

      <section className="section" id="outcomes">
        <div className="section-heading">
          <div><p className="eyebrow">Verified outcomes</p><h2>The study at a glance</h2></div>
          <p>Results generated from the complete 2018 measured dataset. Electrical output and tracker positions are PVLib-derived model results.</p>
        </div>
        <div className="outcome-grid">
          {outcomeCards.map((card) => (
            <article className="outcome-card" key={card.label}>
              <b>{card.value}</b><h3>{card.label}</h3><p>{card.note}</p>
            </article>
          ))}
        </div>
        <div className="comparison-card">
          <div>
            <p className="eyebrow">Annual energy comparison</p>
            <h3>Useful energy unlocked by tracking</h3>
            <p>Gross modeled output before detailed site losses, downtime, soiling, and degradation.</p>
          </div>
          <div className="energy-bars">
            <div className="energy-row"><span>Fixed 23° south</span><div><i style={{ width: "90%" }} /></div><b>201.22 MWh</b></div>
            <div className="energy-row featured"><span>Ideal dual-axis</span><div><i style={{ width: "100%" }} /></div><b>223.59 MWh</b></div>
            <div className="energy-row"><span>Practical dual-axis</span><div><i style={{ width: "99.99%" }} /></div><b>223.56 MWh</b></div>
          </div>
        </div>
      </section>

      <section className="explorer-section" id="explorer">
        <div className="section-heading light">
          <div><p className="eyebrow">Open-Meteo coordinate explorer</p><h2>Screen another location</h2></div>
          <p>Enter any coordinates to view the location on OpenStreetMap and retrieve a live seven-day solar-resource forecast—no API key required.</p>
        </div>
        <form className="coordinate-form" onSubmit={submitCoordinates}>
          <label>Latitude<input value={latitude} onChange={(event) => setLatitude(event.target.value)} inputMode="decimal" aria-label="Latitude" /></label>
          <label>Longitude<input value={longitude} onChange={(event) => setLongitude(event.target.value)} inputMode="decimal" aria-label="Longitude" /></label>
          <button className="button primary" type="submit" disabled={loading}>{loading ? "Loading…" : "Analyze location"}</button>
          <button className="location-button" type="button" onClick={useMyLocation}>◎ Use my location</button>
        </form>
        {error && <p className="error" role="alert">{error}</p>}

        <div className="explorer-grid">
          <div className="map-card">
            <iframe title="Selected coordinate map" src={mapUrl} loading="lazy" />
            <div className="map-caption">
              <div><span className="map-pin">●</span><b>{activeLocation.latitude.toFixed(5)}°, {activeLocation.longitude.toFixed(5)}°</b></div>
              <a href={`https://www.openstreetmap.org/?mlat=${activeLocation.latitude}&mlon=${activeLocation.longitude}#map=12/${activeLocation.latitude}/${activeLocation.longitude}`} target="_blank" rel="noreferrer">Open larger map ↗</a>
            </div>
          </div>
          <div className="weather-card">
            <div className="weather-top">
              <div><p className="eyebrow">Current conditions</p><h3>{forecast?.timezone ?? "Loading location…"}</h3></div>
              <div className="temperature">{forecast ? `${Math.round(forecast.current.temperature_2m)}°C` : "—"}</div>
            </div>
            <div className="weather-metrics">
              <div><span>Humidity</span><b>{forecast ? `${forecast.current.relative_humidity_2m}%` : "—"}</b></div>
              <div><span>Cloud cover</span><b>{forecast ? `${forecast.current.cloud_cover}%` : "—"}</b></div>
              <div><span>Wind speed</span><b>{forecast ? `${forecast.current.wind_speed_10m} km/h` : "—"}</b></div>
            </div>
            <div className="screening">
              <p className="eyebrow">7-day screening estimate</p>
              <div><span>Fixed-array output</span><b>{weeklyFixed.toFixed(0)} kWh</b></div>
              <div><span>Tracker screening output</span><b>{weeklyTracker.toFixed(0)} kWh</b></div>
              <small>Illustrative estimate: forecast GHI × 150 kWp × 0.80 performance ratio; tracker applies the Feni study’s 11.102% gain. It is not a replacement for a full PVLib site simulation.</small>
            </div>
          </div>
        </div>

        <div className="forecast-card">
          <div className="forecast-header"><div><p className="eyebrow">Seven-day solar resource</p><h3>Daily forecast irradiation</h3></div><span>kWh/m²/day</span></div>
          <div className="forecast-bars">
            {daily.map((day) => (
              <div className="forecast-day" key={day.date}>
                <div className="bar-wrap" title={`${day.ghi.toFixed(2)} kWh/m²`}>
                  <i style={{ height: `${Math.max(4, (day.ghi / maxGhi) * 100)}%` }} />
                </div>
                <b>{day.ghi.toFixed(1)}</b><span>{prettyDate(day.date)}</span>
              </div>
            ))}
          </div>
          <div className="forecast-legend"><span><i className="ghi" /> Global horizontal irradiation (GHI)</span><span>Source: Open-Meteo forecast API</span></div>
        </div>
      </section>

      <section className="section evidence" id="evidence">
        <div className="section-heading">
          <div><p className="eyebrow">Research evidence</p><h2>Methods, validation and outputs</h2></div>
          <div className="download-group">
            <a className="button secondary" href="/reports/solar-tracker-report.docx" download>DOCX report</a>
            <a className="button primary" href="/reports/solar-tracker-report.pdf" download>PDF report</a>
          </div>
        </div>
        <div className="evidence-grid">
          <article className="method-card">
            <p className="eyebrow">Data provenance</p>
            <h3>Measured inputs, transparent modeling</h3>
            <ol>
              <li><span>01</span><div><b>Ground measurements</b><p>World Bank/ESMAP BDFE2 station, Feni · 525,600 one-minute observations in 2018.</p></div></li>
              <li><span>02</span><div><b>Quality control & resampling</b><p>Measured records processed into 35,040 local 15-minute intervals.</p></div></li>
              <li><span>03</span><div><b>PVLib simulation</b><p>Solar geometry, POA irradiance, module temperature and 150 kWp power.</p></div></li>
              <li><span>04</span><div><b>Random Forest prediction</b><p>Chronological 80/20 daylight split for tracker angles and power.</p></div></li>
            </ol>
          </article>
          <article className="metrics-card">
            <p className="eyebrow">Machine-learning validation</p>
            <h3>Strong held-out performance</h3>
            {mlMetrics.map((metric) => (
              <div className="metric" key={metric.label}>
                <div><span>{metric.label}</span><b>{metric.value}</b></div>
                <div className="metric-track"><i style={{ width: metric.width }} /></div>
              </div>
            ))}
            <p className="metric-note">Test period: 12 October–31 December 2018 · 3,536 daylight records. Targets are modeled labels, not measured plant outputs.</p>
          </article>
        </div>
        <div className="figure-grid">
          <figure><Image unoptimized src="/results/01_monthly_energy_real_data.png" width={1600} height={900} alt="Monthly energy comparison for fixed and tracking systems" /><figcaption>Monthly energy comparison</figcaption></figure>
          <figure><Image unoptimized src="/results/05_feature_importance_real_data.png" width={1600} height={900} alt="Random Forest power feature importance" /><figcaption>Power feature importance</figcaption></figure>
          <figure><Image unoptimized src="/results/03_tilt_prediction_real_data.png" width={1600} height={900} alt="Actual versus predicted tracker tilt" /><figcaption>Tilt prediction validation</figcaption></figure>
          <figure><Image unoptimized src="/results/06_source_data_quality.png" width={1600} height={900} alt="Measured source data quality summary" /><figcaption>Source-data quality</figcaption></figure>
        </div>
      </section>

      <footer>
        <div><b>SolarTrack Research Dashboard</b><p>Python-based simulation and ML optimization of a dual-axis solar tracking system.</p></div>
        <div><span>Data</span><p>World Bank/ESMAP · Open-Meteo · OpenStreetMap</p></div>
        <div><span>Study location</span><p>Feni, Bangladesh · 2018</p></div>
      </footer>
    </main>
  );
}
