EMAIL SETUP (about 10 minutes, free plan is enough)
1. Create an account at emailjs.com and add an Email Service (your Gmail). EmailJS sends from your Gmail; no backend needed.
2. Create a template. Set "To Email" to your own business email INSIDE the template (this keeps it out of the website).
   Subject:  {{subject}}
   Body:     {{message}}     (the full booking confirmation text)
3. Account > General: copy the Public Key. Account > Security: restrict allowed domains to your website domain.
4. Open script.js and fill:  const EMAILJS_CONFIG = { serviceId: "...", templateId: "...", publicKey: "..." };
Email is OPTIONAL. If these three are empty (or the email fails), Get Estimation still opens WhatsApp with the full booking message.
NOTE: WhatsApp click-to-chat only pre-fills the message; the customer presses Send, and the site cannot confirm that.
For real delivery confirmation you need the WhatsApp Business Cloud API with a webhook (requires a Meta business account and a small server/serverless function).

LOCATION SEARCH (Pickup / Drop)
Default: free Photon search (OpenStreetMap data). Works with no key, but results are less complete than Google, and the free service has fair-use limits.
Recommended: Google Places. Steps:
1. console.cloud.google.com -> create a project, turn on billing, enable "Places API (New)" and "Geocoding API".
2. Credentials -> create an API key. Under "Application restrictions" choose Websites and add only your domain (e.g. https://yourdomain.com/*).
   Under "API restrictions" allow only those two APIs. Set a daily quota and a budget alert.
3. Paste the key into location-autocomplete.js:  const LOCATION_CONFIG = { googleMapsApiKey: "YOUR_KEY" };
A browser-side Google key is normal and safe ONLY when restricted like this. The site already limits cost: 2-letter minimum, 300 ms wait, cached repeats, cancelled stale requests, session tokens, and minimal fields.
The small map preview uses Leaflet and OpenStreetMap tiles (free, light use).
