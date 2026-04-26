// Netlify Serverless Function
// File: netlify/functions/submit-form.js
//
// This runs on Netlify's servers (not in the browser).
// It receives the form data, adds the contact to Systeme.io,
// and sends you a notification email via EmailJS.

exports.handler = async function (event, context) {
  // Only allow POST requests
  if (event.httpMethod !== "POST") {
    return { statusCode: 405, body: "Method Not Allowed" };
  }

  // ── Parse the incoming form data ──────────────────────────────────────────
  let data;
  try {
    data = JSON.parse(event.body);
  } catch (e) {
    return { statusCode: 400, body: "Invalid form data" };
  }

  const { fullName, email, helpType, message, updates } = data;

  // Basic validation
  if (!fullName || !email) {
    return {
      statusCode: 400,
      body: JSON.stringify({ error: "Name and email are required." }),
    };
  }

  // ── 1. ADD CONTACT TO SYSTEME.IO ─────────────────────────────────────────
  // Your Systeme.io API key is stored as an environment variable (set in Netlify dashboard)
  const SYSTEME_API_KEY = process.env.SYSTEME_API_KEY;

  try {
    const systemeResponse = await fetch("https://api.systeme.io/api/contacts", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-API-Key": SYSTEME_API_KEY,
      },
      body: JSON.stringify({
        email: email,
        firstName: fullName.split(" ")[0],
        lastName: fullName.split(" ").slice(1).join(" ") || "",
        // Tag the contact with how they want to help — visible in your Systeme.io dashboard
        fields: [
          {
            slug: "how_they_want_to_help",
            value: helpType || "Not specified",
          },
        ],
        // Add to your tag so automation can trigger
        // Replace "warm-hands-inquiry" with the exact tag name you create in Systeme.io
        tags: ["warm-hands-inquiry"],
      }),
    });

    if (!systemeResponse.ok) {
      const errorText = await systemeResponse.text();
      console.error("Systeme.io error:", errorText);
      // We continue even if Systeme.io fails — we still send you an email
    }
  } catch (err) {
    console.error("Systeme.io fetch failed:", err);
  }

  // ── 2. SEND YOU A NOTIFICATION EMAIL ────────────────────────────────────
  // Using EmailJS (free tier: 200 emails/month — enough for a charity initiative)
  // Your EmailJS credentials are stored as environment variables
  const EMAILJS_SERVICE_ID = process.env.EMAILJS_SERVICE_ID;
  const EMAILJS_TEMPLATE_ID = process.env.EMAILJS_TEMPLATE_ID;
  const EMAILJS_PUBLIC_KEY = process.env.EMAILJS_PUBLIC_KEY;

  try {
    await fetch("https://api.emailjs.com/api/v1.0/email/send", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        service_id: EMAILJS_SERVICE_ID,
        template_id: EMAILJS_TEMPLATE_ID,
        user_id: EMAILJS_PUBLIC_KEY,
        template_params: {
          from_name: fullName,
          from_email: email,
          help_type: helpType || "Not specified",
          message: message || "No message provided",
          wants_updates: updates ? "Yes" : "No",
          to_email: process.env.NOTIFICATION_EMAIL, // Your email address
        },
      }),
    });
  } catch (err) {
    console.error("EmailJS failed:", err);
  }

  // ── 3. RETURN SUCCESS ────────────────────────────────────────────────────
  return {
    statusCode: 200,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ success: true }),
  };
};
