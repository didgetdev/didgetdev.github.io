async function loadBeats() {
    try {
        const container = document.getElementById("beatsContainer");

        if (!container) {
            throw new Error("beatsContainer not found");
        }
        container.textContent = "Loading beats...";
        
        const userEmail = sessionStorage.getItem("userEmail");

        if (!userEmail) {
            console.error("User is not logged in");
            return;
        }

        const email = "didgetbeats@gmail.com";

        const requestBody = {
           email: email,
           emailUser: userEmail
        };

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

        price.textContent = "$" + Number(file.price).toFixed(2);

        // AUDIO PLAYER
        const audio = document.createElement("audio");

        audio.controls = true;
        audio.preload = "none";
        audio.src = streamUrl;

        // Track streaming time
        setupStreamTracking(audio, userEmail);

        // BUY BUTTON
        const buyButton = document.createElement("button");

        buyButton.textContent = "Buy Beat";
        buyButton.className = "buy-beat-button";

        buyButton.addEventListener("click", async () => {

           buyButton.disabled = true;
           buyButton.textContent = "Processing...";

           try {
              await buyBeat(file, email, userEmail);
           } catch (error) {
              console.error("Purchase failed:", error);
              alert("Purchase failed: " + error.message);
           } finally {
              buyButton.disabled = false;
              buyButton.textContent = "Buy Beat";
           }
        });

        // ADD TO CARD
        card.appendChild(image);
        card.appendChild(title);
        card.appendChild(genre);
        card.appendChild(duration);
        card.appendChild(price);
        card.appendChild(audio);
        card.appendChild(buyButton);

        container.appendChild(card);
    });
}

function setupStreamTracking(audio, userEmail) {

    let lastUpdate = 0;
    let pendingSeconds = 0;
    let updating = false;
    let stopped = false;

    audio.addEventListener("play", () => {
        lastUpdate = performance.now();
    });

    audio.addEventListener("pause", () => {
        lastUpdate = 0;
    });

    audio.addEventListener("ended", () => {
        lastUpdate = 0;
    });

    audio.addEventListener("timeupdate", async () => {

        if (audio.paused || stopped) {
           return;
        }

        const now = performance.now();

        if (!lastUpdate) {
           lastUpdate = now;
           return;
        }

        const elapsed = Math.min(
           (now - lastUpdate) / 1000,
           5
        );

        lastUpdate = now;
        pendingSeconds += elapsed;

        if (updating) {
           return;
        }

        const addedTime = Math.floor(pendingSeconds);

        if (addedTime < 1) {
           return;
        }

        pendingSeconds -= addedTime;

        updating = true;

        try {

            const response = await fetch(
                BACKEND_URL + "/wav/updateStreamTime",
                {
                    method: "POST",
                    credentials: "include",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({
                        email: userEmail,
                        addedTime
                    })
                }
            );

            const data = await response.json();

            if (!response.ok || !data.success) {
                throw new Error(
                    data.error || "Could not update streaming time"
                );
            }

            const streamTime = Number(data.streamTime);

            const storedTotal = sessionStorage.getItem("totalStreamTime");

            if (storedTotal === null) {
               console.error("totalStreamTime missing from login session");
               audio.pause();
               return;
            }

            const totalStreamTime = Number(storedTotal);

            if (!Number.isFinite(streamTime) ||
               !Number.isFinite(totalStreamTime)) {
               console.error("Invalid streaming time values");
               audio.pause();
               return;
            }

            if (streamTime >= totalStreamTime) {

               stopped = true;
               audio.pause();

               alert("You've reached your streaming limit.");
            }

            } catch (error) {

            audio.pause();

            console.error("Stream tracking failed:", error);

        } finally {
            updating = false;
        }
    });
}

async function buyBeat(file, sellerEmail, userEmail) {

    // STEP 1: Get customer ID
    const customerResponse = await fetch(
        BACKEND_URL + "/payment/getCustomerId",
        {
            method: "POST",
            credentials: "include",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                email: userEmail
            })
        }
    );

    const customerData = await customerResponse.json();

    if (!customerResponse.ok ||
        !customerData.success ||
        !customerData.customerId) {

        throw new Error(
            customerData.error || "Could not retrieve customer ID"
        );
    }

    // STEP 2: Calculate amount in cents
    const amount = Math.round(Number(file.price) * 100);

    if (!Number.isSafeInteger(amount) || amount < 50) {
        throw new Error("Invalid beat price");
    }

    // STEP 3: Create PaymentIntent
    const paymentResponse = await fetch(
        BACKEND_URL + "/payment/paymentIntent",
        {
            method: "POST",
            credentials: "include",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                customerId: customerData.customerId,
                amount: amount,
                email: userEmail,
                seller: sellerEmail
            })
        }
    );

    const paymentData = await paymentResponse.json();

    if (!paymentResponse.ok || !paymentData.success) {
        throw new Error(
            paymentData.error || "Could not create payment"
        );
    }

    // STEP 4: Confirm payment using Stripe.js
    const checkoutElements = stripe.elements({
       clientSecret: paymentData.clientSecret,
       customerSessionClientSecret:
           paymentData.customerSessionClientSecret,

       appearance: {
           theme: "night"
       }
   });

   const paymentElement = checkoutElements.create("payment", {
       layout: "accordion"
   });

   paymentElement.mount("#beatPaymentElement");

    if (result.error) {
        throw new Error(result.error.message);
    }

    if (result.paymentIntent?.status === "succeeded") {

    const paymentId = result.paymentIntent.id;

    await retrievePurchasedBeat(
        file,
        sellerEmail,
        userEmail,
        paymentId
    );

    alert("Payment successful!");

    } else {
        throw new Error("Payment has not completed");
    }
}

async function retrievePurchasedBeat(
    file,
    sellerEmail,
    buyerEmail,
    paymentId
) {

    const response = await fetch(
        BACKEND_URL + "/payment/purchaseWav",
        {
            method: "POST",
            credentials: "include",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                sellerEmail,
                buyerEmail,
                filename: file.filename,
                paymentId
            })
        }
    );

    const data = await response.json();

    if (!response.ok || !data.success) {
        throw new Error(
            data.error || "Could not retrieve purchased beat"
        );
    }

    displayPurchasedBeat({
        filename: file.filename,
        price: file.price,
        sellerEmail,
        date: Date.now(),
        downloadUrl: data.downloadUrl
    });

    return data.downloadUrl;
}
