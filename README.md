# Solar Tracker Research Web App

A simple, responsive Next.js dashboard for the project **Python-Based
Simulation and Machine Learning Optimization of a Dual-Axis Solar Tracking
System**.

The app presents the verified Feni 2018 research outcomes and provides an
interactive coordinate explorer using:

- Open-Meteo Forecast API for current weather and seven-day solar radiation
- OpenStreetMap for coordinate visualization
- Static project results and research figures
- Downloadable DOCX and PDF project reports

No Firebase account, API key, or paid service is required.

## 1. Requirements

Install:

1. Visual Studio Code
2. Node.js 22 LTS or newer
3. Git
4. A free GitHub account
5. A free Vercel account

Confirm the tools in the VS Code terminal:

```powershell
node --version
npm --version
git --version
```

## 2. Run locally

Open this folder in VS Code, then open **Terminal → New Terminal**:

```powershell
npm install
npm run dev
```

Open:

```text
http://localhost:3000
```

Stop the server with `Ctrl + C`.

## 3. Verify before publishing

```powershell
npm run lint
npm run build
```

Both commands must finish without an error.

## 4. Upload to a new GitHub repository

Create an empty GitHub repository named:

```text
solar-tracker-webapp
```

Do not add a README, `.gitignore`, or license on the GitHub creation screen.
Then run the following inside this project folder. Replace `YOUR_USERNAME`
with your GitHub username.

```powershell
git init
git add .
git commit -m "Build solar tracker research dashboard"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/solar-tracker-webapp.git
git push -u origin main
```

For the known project account, the remote command would be:

```powershell
git remote add origin https://github.com/mazid07066/solar-tracker-webapp.git
```

## 5. Deploy through Vercel

1. Sign in at <https://vercel.com> with GitHub.
2. Select **Add New → Project**.
3. Import `solar-tracker-webapp`.
4. Keep **Framework Preset: Next.js**.
5. Keep **Root Directory: `./`**.
6. Do not add environment variables.
7. Select **Deploy**.

Each later push to the `main` branch will trigger a new Vercel deployment.

## 6. How the coordinate explorer works

The client sends only the entered latitude and longitude to Open-Meteo:

```text
https://api.open-meteo.com/v1/forecast
```

It requests:

- Current temperature
- Relative humidity
- Cloud cover
- Wind speed
- Hourly global horizontal radiation
- Hourly direct normal irradiance
- Hourly diffuse radiation

Hourly radiation values are grouped by local date. The daily irradiation is
estimated as:

```text
Daily GHI (kWh/m²/day) = sum of hourly GHI values / 1000
```

The seven-day fixed-array screening output is:

```text
Energy = forecast GHI × 150 kWp × 0.80 performance ratio
```

The tracker screening output applies the verified Feni practical tracking gain:

```text
Tracker energy = fixed screening energy × 1.11102
```

This is clearly labeled as a **screening estimate**. It is not presented as a
new PVLib simulation or measured PV-plant result.

## 7. Important academic distinction

The original study uses a hybrid measured-and-modeled dataset:

- Measured: irradiance and meteorological inputs from World Bank/ESMAP BDFE2
- Modeled: solar geometry, tracker positions, plane-of-array irradiance,
  module temperature, and 150 kWp PV power

The Open-Meteo coordinate tool is a separate live forecast feature. Changing
the coordinates does not retrain the Random Forest models or replace the
verified Feni 2018 results.

## 8. Main files

```text
app/
  globals.css             Complete responsive visual design
  layout.tsx              Metadata and root layout
  page.tsx                Main route
  solar-dashboard.tsx     UI, Open-Meteo fetch, map, calculations
public/
  reports/                PDF and DOCX project reports
  results/                Report-ready research figures
```

## 9. Optional Firebase upgrade

Firebase is not needed for the basic deployment. Add it only if the app must
save favorite locations, user notes, analysis history, or authenticated users.
The current stateless architecture is faster to finish, free to run, and easier
to defend during a project presentation.

## 10. Troubleshooting

### `npm` is not recognized

Install Node.js 22 LTS, close VS Code completely, reopen it, and retry.

### Vercel build fails

Run locally:

```powershell
npm install
npm run lint
npm run build
```

Fix the first local error, commit the correction, and push again.

### Weather does not load

Check the internet connection and confirm that the latitude is between -90 and
90 and longitude is between -180 and 180. Open-Meteo requires no API key.

### Map does not appear

Some privacy extensions block embedded maps. Use the **Open larger map** link,
or allow OpenStreetMap for the deployed site.

## Verified project results shown in the app

- 35,040 fifteen-minute records
- Fixed system: 201,223.980 kWh/year
- Ideal dual-axis: 223,590.546 kWh/year
- Practical dual-axis: 223,564.686 kWh/year
- Practical gain: 11.102%
- Tilt MAE: 0.050°
- Circular azimuth MAE: 1.064°
- Power MAE: 0.918 kW
- Power R²: 0.9982
