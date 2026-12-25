console.log("content.js loaded");

async function loadBeats() {
    console.log("loadBeats() started");
    try {
        const container = document.getElementById("beatsContainer");
        console.log("2. Container:", container);

        if (!container) {
            throw new Error("beatsContainer not found");
        }
        container.textContent = "Loading beats...";

        console.log("3. Container updated");
        const userEmail = sessionStorage.getItem("userEmail");

        console.log("Email: " + userEmail);

        if (!userEmail) {
            console.error("User is not logged in");
            return;
        }

        const email = "didgetbeats@gmail.com";

        const requestBody = {
           email: email,
           userEmail: userEmail
        };

        console.log("STEP 2: Request body:", requestBody);

        const response = await fetch(
           BACKEND_URL + "/wav/listWavs",
           {
              method: "POST",
              headers: {
                "Content-Type": "application/json"
              },
              body: JSON.stringify(requestBody)
           }
        );

        if (!response.ok) {
            throw new Error("Failed to load beats");
        }

        const data = await response.json();

        if (!data.success) {
            throw new Error(data.error || "Failed to load beats");
        }

        displayBeats(data.files, email, userEmail);

    } catch (error) {
        console.error("Error loading beats:", error);
        container.textContent = "Could not load beats.";
    }
}

function displayBeats(files, email, userEmail) {

    const container = document.getElementById("beatsContainer");

    container.innerHTML = "";

    if (!Array.isArray(files) || files.length === 0) {
        container.textContent = "No beats available.";
        return;
    }

    files.forEach(file => {

        if (!file.filename || !file.bmpStored) {
           console.warn("Skipping invalid beat:", file);
           return;
        }

        const card = document.createElement("div");
        card.className = "beat-card";

        // WAV STORED NAME
        const storedName = email + "__" + file.filename;

        // WAV STREAM URL
        const streamUrl =
            BACKEND_URL +
            "/wav/stream/" +
            encodeURIComponent(storedName) +
            "?email=" +
            encodeURIComponent(userEmail);

        // BMP STREAM URL
        const bmpUrl =
            BACKEND_URL +
            "/wav/stream-bmp/" +
            encodeURIComponent(file.bmpStored) +
            "?email=" +
            encodeURIComponent(userEmail);

        // IMAGE
        const image = document.createElement("img");

        image.src = bmpUrl;
        image.className = "beat-image";
        image.alt = file.filename || "Beat cover";
        image.loading = "lazy";

        // TITLE
        const title = document.createElement("p");

        title.textContent = file.filename || "Untitled Beat";

        // GENRE
        const genre = document.createElement("p");

        genre.textContent = file.genre || "";

        // DURATION
        const duration = document.createElement("p");

        duration.textContent = file.duration || "";

        // PRICE
        const price = document.createElement("p");

        price.textContent = file.price
            ? file.price
            : "Free";

        // AUDIO PLAYER
        const audio = document.createElement("audio");

        audio.controls = true;
        audio.preload = "none";
        audio.src = streamUrl;

        // ADD TO CARD
        card.appendChild(image);
        card.appendChild(title);
        card.appendChild(genre);
        card.appendChild(duration);
        card.appendChild(price);
        card.appendChild(audio);

        container.appendChild(card);
    });
}
