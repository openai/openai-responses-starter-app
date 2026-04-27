export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const location = searchParams.get("location");
    const unit = searchParams.get("unit");

    if (!location) {
      return new Response(JSON.stringify({ error: "Location is required" }), {
        status: 400,
      });
    }

    // 1. Get coordinates for the city
    const geoRes = await fetch(
      `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(
        location
      )}&format=json`,
      {
        headers: {
          "User-Agent": "openai-responses-starter-app/1.0",
          Accept: "application/json",
        },
      }
    );
    const geoText = await geoRes.text();

    if (!geoRes.ok) {
      console.error("Geocoding error:", geoRes.status, geoText);
      return new Response(JSON.stringify({ error: "Unable to geocode location" }), {
        status: 502,
      });
    }

    let geoData: Array<{ lat: string; lon: string }>;
    try {
      geoData = JSON.parse(geoText);
    } catch (error) {
      console.error("Invalid geocoding response:", geoText, error);
      return new Response(
        JSON.stringify({ error: "Invalid geocoding response" }),
        { status: 502 }
      );
    }

    if (!geoData.length) {
      return new Response(JSON.stringify({ error: "Invalid location" }), {
        status: 404,
      });
    }

    const { lat, lon } = geoData[0];

    // 2. Fetch weather data from Open-Meteo
    const weatherRes = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&hourly=temperature_2m&temperature_unit=${
        unit ?? "celsius"
      }`
    );

    const weatherText = await weatherRes.text();

    if (!weatherRes.ok) {
      console.error("Weather API error:", weatherRes.status, weatherText);
      return new Response(
        JSON.stringify({ error: "Failed to fetch weather data" }),
        { status: 502 }
      );
    }

    let weather: {
      hourly: {
        time: string[];
        temperature_2m: number[];
      };
    };
    try {
      weather = JSON.parse(weatherText);
    } catch (error) {
      console.error("Invalid weather response:", weatherText, error);
      return new Response(
        JSON.stringify({ error: "Invalid weather response" }),
        { status: 502 }
      );
    }

    // 3. Get current UTC time in ISO format
    const now = new Date();
    const currentHourISO = now.toISOString().slice(0, 13) + ":00";

    // 4. Get current temperature
    const index = weather.hourly.time.indexOf(currentHourISO);
    const currentTemperature =
      index !== -1 ? weather.hourly.temperature_2m[index] : null;

    if (currentTemperature === null) {
      return new Response(
        JSON.stringify({ error: "Temperature data unavailable" }),
        { status: 500 }
      );
    }

    return new Response(JSON.stringify({ temperature: currentTemperature }), {
      status: 200,
    });
  } catch (error) {
    console.error("Error getting weather:", error);
    return new Response(JSON.stringify({ error: "Error getting weather" }), {
      status: 500,
    });
  }
}
