// ============================================================
// MAGIC BEATS - WEBSITE CONTENT
// ============================================================

// ------------------------------------------------------------
// CONFIGURATION
// ------------------------------------------------------------

const BEAT_SELLER_EMAIL = "didgetbeats@gmail.com";

const PENDING_BEAT_PURCHASE_KEY = "pendingBeatPurchase";


// ------------------------------------------------------------
// CHECKOUT STATE
// ------------------------------------------------------------

let beatCheckoutElements = null;
let beatPaymentElement = null;
let currentBeatPurchase = null;

let beatPaymentBusy = false;
let beatCheckoutLoading = false;
let beatPaymentCompleted = false;

let beatPaymentReturnBusy = false;


// ------------------------------------------------------------
// HELPERS
// ------------------------------------------------------------

function getBeatUserEmail() {
    return sessionStorage.getItem("userEmail");
}


function getPendingBeatPurchase() {

    const stored = sessionStorage.getItem(
        PENDING_BEAT_PURCHASE_KEY
    );

    if (!stored) {
        return null;
    }

    try {
        return JSON.parse(stored);
    } catch (error) {
        console.error("Invalid pending purchase:", error);

        // Do not automatically delete payment recovery data.
        return null;
    }
}


function savePendingBeatPurchase(purchase) {

    sessionStorage.setItem(
        PENDING_BEAT_PURCHASE_KEY,
        JSON.stringify(purchase)
    );
}


function clearPendingBeatPurchase() {

    sessionStorage.removeItem(
        PENDING_BEAT_PURCHASE_KEY
    );
}


function setBeatPaymentError(message) {

    const element = document.getElementById(
        "beatPaymentError"
    );

    if (element) {
        element.textContent = message;
    }
}


async function beatPost(endpoint, body) {

    const response = await fetch(
        BACKEND_URL + endpoint,
        {
            method: "POST",
            credentials: "include",

            headers: {
                "Content-Type": "application/json"
            },

            body: JSON.stringify(body)
        }
    );

    const raw = await response.text();

    let data;

    try {
        data = JSON.parse(raw);
    } catch (error) {
        throw new Error(
            "Invalid server response (" +
            response.status +
            ")"
        );
    }

    if (!response.ok || !data.success) {
        throw new Error(
            data.error || "Server request failed"
        );
    }

    return data;
}


// ============================================================
// LOAD BEATS
// ============================================================

async function loadBeats() {

    const container = document.getElementById(
        "beatsContainer"
    );

    if (!container) {
        console.error("beatsContainer not found");
        return;
    }

    container.textContent = "Loading beats...";

    try {

        const userEmail = getBeatUserEmail();

        if (!userEmail) {

            container.textContent =
                "Please sign in to explore beats.";

            return;
        }

        const data = await beatPost(
            "/wav/listWavs",
            {
                email: BEAT_SELLER_EMAIL,
                emailUser: userEmail
            }
        );

        displayBeats(
            data.files,
            BEAT_SELLER_EMAIL,
            userEmail
        );

    } catch (error) {

        console.error("Error loading beats:", error);

        container.textContent =
            "Could not load beats.";
    }
}


// ============================================================
// DISPLAY BEATS
// ============================================================

function displayBeats(files, sellerEmail, userEmail) {

    const container = document.getElementById(
        "beatsContainer"
    );

    if (!container) {
        return;
    }

    container.replaceChildren();

    if (!Array.isArray(files) || files.length === 0) {

        container.textContent =
            "No beats available.";

        return;
    }

    files.forEach(file => {

        if (!file.filename || !file.bmpStored) {

            console.warn(
                "Skipping invalid beat:",
                file
            );

            return;
        }

        // ----------------------------------------------------
        // CARD
        // ----------------------------------------------------

        const card = document.createElement("div");

        card.className = "beat-card";


        // ----------------------------------------------------
        // WAV URL
        // ----------------------------------------------------

        const storedName =
            sellerEmail + "__" + file.filename;

        const streamUrl =
            BACKEND_URL +
            "/wav/stream/" +
            encodeURIComponent(storedName) +
            "?email=" +
            encodeURIComponent(userEmail);


        // ----------------------------------------------------
        // BMP URL
        // ----------------------------------------------------

        const bmpUrl =
            BACKEND_URL +
            "/wav/stream-bmp/" +
            encodeURIComponent(file.bmpStored) +
            "?email=" +
            encodeURIComponent(userEmail);


        // ----------------------------------------------------
        // IMAGE
        // ----------------------------------------------------

        const image = document.createElement("img");

        image.src = bmpUrl;
        image.className = "beat-image";
        image.alt = file.filename;
        image.loading = "lazy";


        // ----------------------------------------------------
        // TITLE
        // ----------------------------------------------------

        const title = document.createElement("p");

        title.textContent = file.filename;


        // ----------------------------------------------------
        // GENRE
        // ----------------------------------------------------

        const genre = document.createElement("p");

        genre.textContent = file.genre || "";


        // ----------------------------------------------------
        // DURATION
        // ----------------------------------------------------

        const duration = document.createElement("p");

        duration.textContent = file.duration || "";


        // ----------------------------------------------------
        // PRICE
        // ----------------------------------------------------

        const price = document.createElement("p");

        const numericPrice = Number(file.price);

        price.textContent =
            Number.isFinite(numericPrice)
                ? "$" + numericPrice.toFixed(2)
                : "Price unavailable";


        // ----------------------------------------------------
        // AUDIO PLAYER
        // ----------------------------------------------------

        const audio = document.createElement("audio");

        audio.controls = true;
        audio.preload = "none";
        audio.src = streamUrl;

        setupStreamTracking(
            audio,
            userEmail
        );


        // ----------------------------------------------------
        // ONLY ONE AUDIO PLAYER AT A TIME
        // ----------------------------------------------------

        audio.addEventListener("play", () => {

            document.querySelectorAll(
                ".beat-card audio"
            ).forEach(otherAudio => {

                if (otherAudio !== audio) {
                    otherAudio.pause();
                }
            });
        });


        // ----------------------------------------------------
        // BUY BUTTON
        // ----------------------------------------------------

        const buyButton = document.createElement("button");

        buyButton.textContent = "Buy Beat";
        buyButton.className = "buy-beat-button";

        buyButton.disabled =
            !Number.isFinite(numericPrice);


        buyButton.addEventListener("click", async () => {

            if (
                beatPaymentBusy ||
                beatCheckoutLoading ||
                beatPaymentReturnBusy
            ) {
                return;
            }

            buyButton.disabled = true;
            buyButton.textContent = "Processing...";

            try {

                await buyBeat(
                    file,
                    sellerEmail,
                    userEmail
                );

            } catch (error) {

                console.error(
                    "Could not open checkout:",
                    error
                );

                alert(
                    "Could not open checkout: " +
                    error.message
                );

            } finally {

                buyButton.disabled =
                    !Number.isFinite(numericPrice);

                buyButton.textContent = "Buy Beat";
            }
        });


        // ----------------------------------------------------
        // BUILD CARD
        // ----------------------------------------------------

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


// ============================================================
// STREAMING TIME TRACKING
// ============================================================

function setupStreamTracking(audio, userEmail) {

    let lastUpdate = 0;
    let pendingSeconds = 0;

    let updating = false;
    let stopped = false;


    audio.addEventListener("play", () => {

        if (stopped) {
            audio.pause();
            return;
        }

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

        const addedTime = Math.floor(
            pendingSeconds
        );

        if (addedTime < 1) {
            return;
        }

        pendingSeconds -= addedTime;

        updating = true;

        try {

            const data = await beatPost(
                "/wav/updateStreamTime",
                {
                    email: userEmail,
                    addedTime: addedTime
                }
            );

            const streamTime = Number(
                data.streamTime
            );

            const storedTotal = sessionStorage.getItem(
                "totalStreamTime"
            );

            if (storedTotal === null) {

                throw new Error(
                    "totalStreamTime missing from login session"
                );
            }

            const totalStreamTime = Number(
                storedTotal
            );

            if (
                !Number.isFinite(streamTime) ||
                !Number.isFinite(totalStreamTime)
            ) {

                throw new Error(
                    "Invalid streaming time values"
                );
            }

            if (streamTime >= totalStreamTime) {

                stopped = true;

                audio.pause();

                alert(
                    "You've reached your streaming limit."
                );
            }

        } catch (error) {

            audio.pause();

            // Keep failed time available for retry.
            pendingSeconds += addedTime;

            console.error(
                "Stream tracking failed:",
                error
            );

        } finally {

            updating = false;
        }
    });
}


// ============================================================
// CHECKOUT CLEANUP
// ============================================================

function resetBeatCheckoutUI() {

    if (beatPaymentElement) {

        beatPaymentElement.unmount();

        beatPaymentElement = null;
    }

    beatCheckoutElements = null;
    currentBeatPurchase = null;

    const checkout = document.getElementById(
        "beatCheckout"
    );

    if (checkout) {
        checkout.hidden = true;
    }

    setBeatPaymentError("");
}


function closeBeatCheckout() {

    if (
        beatPaymentBusy ||
        beatCheckoutLoading ||
        beatPaymentCompleted ||
        beatPaymentReturnBusy
    ) {
        return;
    }

    resetBeatCheckoutUI();
}


// ============================================================
// OPEN BEAT CHECKOUT
// ============================================================

async function buyBeat(file, sellerEmail, userEmail) {

    if (
        beatPaymentBusy ||
        beatCheckoutLoading ||
        beatPaymentReturnBusy
    ) {
        return;
    }

    if (beatPaymentCompleted) {

        throw new Error(
            "Your previous payment succeeded, " +
            "but the purchase is still being processed."
        );
    }

    // Do not overwrite recovery information from an
    // existing purchase.
    const existingPurchase = sessionStorage.getItem(
        PENDING_BEAT_PURCHASE_KEY
    );

    if (existingPurchase) {

        throw new Error(
            "You have a pending purchase. " +
            "Please complete or resolve it first."
        );
    }

    beatCheckoutLoading = true;

    let paymentCreated = false;

    try {

        resetBeatCheckoutUI();

        if (
            !file ||
            !file.filename ||
            !sellerEmail ||
            !userEmail
        ) {

            throw new Error(
                "Missing purchase information"
            );
        }

        const amount = Math.round(
            Number(file.price) * 100
        );

        if (
            !Number.isSafeInteger(amount) ||
            amount < 50
        ) {

            throw new Error(
                "Invalid beat price"
            );
        }


        // ----------------------------------------------------
        // STEP 1: GET CUSTOMER ID
        // ----------------------------------------------------

        const customerData = await beatPost(
            "/payment/getCustomerId",
            {
                email: userEmail
            }
        );

        if (!customerData.customerId) {

            throw new Error(
                "Could not retrieve customer ID"
            );
        }


        // ----------------------------------------------------
        // STEP 2: CREATE PAYMENT INTENT
        // ----------------------------------------------------

        const paymentData = await beatPost(
            "/payment/paymentIntent",
            {
                customerId: customerData.customerId,
                amount: amount,
                email: userEmail,
                seller: sellerEmail,
                filename: file.filename
            }
        );

        if (
            !paymentData.clientSecret ||
            !paymentData.paymentId
        ) {

            throw new Error(
                "Missing Stripe checkout credentials"
            );
        }


        // ----------------------------------------------------
        // STEP 3: STORE PURCHASE
        // ----------------------------------------------------

        currentBeatPurchase = {

            file: {
                filename: file.filename,
                price: file.price
            },

            sellerEmail: sellerEmail,
            userEmail: userEmail,

            paymentId: paymentData.paymentId,

            // No payment confirmation has been attempted yet.
            confirmationStarted: false
        };

        savePendingBeatPurchase(
            currentBeatPurchase
        );

        paymentCreated = true;


        // ----------------------------------------------------
        // STEP 4: INITIALIZE STRIPE
        // ----------------------------------------------------

        const elementsOptions = {

            clientSecret: paymentData.clientSecret,

            appearance: {
                theme: "night"
            }
        };

        if (paymentData.customerSessionClientSecret) {

            elementsOptions.customerSessionClientSecret =
                paymentData.customerSessionClientSecret;
        }

        beatCheckoutElements = stripe.elements(
            elementsOptions
        );

        beatPaymentElement = beatCheckoutElements.create(
            "payment",
            {
                layout: "accordion"
            }
        );


        // ----------------------------------------------------
        // STEP 5: SHOW CHECKOUT
        // ----------------------------------------------------

        const checkout = document.getElementById(
            "beatCheckout"
        );

        const checkoutName = document.getElementById(
            "checkoutBeatName"
        );

        if (!checkout || !checkoutName) {

            throw new Error(
                "Checkout HTML elements not found"
            );
        }

        checkoutName.textContent =
            file.filename +
            " - $" +
            Number(file.price).toFixed(2);

        setBeatPaymentError("");

        checkout.hidden = false;

        beatPaymentElement.mount(
            "#beatPaymentElement"
        );

        checkout.scrollIntoView({
            behavior: "smooth",
            block: "start"
        });

    } catch (error) {

        console.error(
            "buyBeat failed:",
            error
        );

        resetBeatCheckoutUI();

        // Preserve the PaymentIntent information if one
        // was already created. It may need to be recovered.
        if (!paymentCreated) {
            clearPendingBeatPurchase();
        }

        throw error;

    } finally {

        beatCheckoutLoading = false;
    }
}


// ============================================================
// CONFIRM BEAT PURCHASE
// ============================================================

async function confirmBeatPurchase(event) {

    event.preventDefault();

    if (beatPaymentCompleted) {

        setBeatPaymentError(
            "Payment already succeeded. " +
            "Please wait for your purchase."
        );

        return;
    }

    if (
        beatPaymentBusy ||
        beatPaymentReturnBusy ||
        !beatCheckoutElements ||
        !currentBeatPurchase
    ) {
        return;
    }

    const button = document.getElementById(
        "confirmBeatPayment"
    );

    beatPaymentBusy = true;

    if (button) {

        button.disabled = true;
        button.textContent = "Processing...";
    }

    setBeatPaymentError("");

    let paymentSucceeded = false;

    try {

        // Mark confirmation as started before contacting Stripe.
        // This prevents an uncertain payment from being
        // accidentally replaced by another checkout.
        currentBeatPurchase.confirmationStarted = true;

        savePendingBeatPurchase(
            currentBeatPurchase
        );

        const result = await stripe.confirmPayment({

            elements: beatCheckoutElements,

            confirmParams: {

                return_url:
                    window.location.origin +
                    window.location.pathname
            },

            redirect: "if_required"
        });

        if (result.error) {

            // Stripe returned an explicit confirmation error.
            // The user may correct the payment information.
            currentBeatPurchase.confirmationStarted = false;

            savePendingBeatPurchase(
                currentBeatPurchase
            );

            throw new Error(
                result.error.message
            );
        }

        const paymentIntent = result.paymentIntent;

        if (paymentIntent?.status === "succeeded") {

            paymentSucceeded = true;

            beatPaymentCompleted = true;

            const purchase = currentBeatPurchase;

            await retrievePurchasedBeat(
                purchase.file,
                purchase.sellerEmail,
                purchase.userEmail,
                paymentIntent.id
            );

            clearPendingBeatPurchase();

            resetBeatCheckoutUI();

            beatPaymentCompleted = false;

            alert(
                "Payment successful!"
            );

        } else {

            setBeatPaymentError(
                "Payment status: " +
                (paymentIntent?.status || "unknown") +
                ". Please wait for confirmation."
            );
        }

    } catch (error) {

        console.error(
            "Beat payment error:",
            error
        );

        if (paymentSucceeded) {

            setBeatPaymentError(
                "Payment succeeded, but your download " +
                "is not ready. Do not pay again. " +
                "Please contact support if the purchase " +
                "does not appear."
            );

        } else {

            setBeatPaymentError(
                error.message
            );
        }

    } finally {

        beatPaymentBusy = false;

        if (button) {

            button.disabled = beatPaymentCompleted;

            button.textContent = beatPaymentCompleted
                ? "Payment Received"
                : "Pay Now";
        }
    }
}


// ============================================================
// RETRIEVE PURCHASED BEAT
// ============================================================

async function retrievePurchasedBeat(
    file,
    sellerEmail,
    buyerEmail,
    paymentId
) {

    if (
        !file?.filename ||
        !sellerEmail ||
        !buyerEmail ||
        !paymentId
    ) {

        throw new Error(
            "Missing purchase fulfillment information"
        );
    }

    const data = await beatPost(
        "/payment/purchaseWav",
        {
            sellerEmail: sellerEmail,
            buyerEmail: buyerEmail,
            filename: file.filename,
            paymentId: paymentId
        }
    );

    if (!data.downloadUrl) {

        throw new Error(
            "Could not retrieve purchased beat"
        );
    }

    if (typeof displayPurchasedBeat === "function") {

        displayPurchasedBeat({

            filename: file.filename,
            price: file.price,
            sellerEmail: sellerEmail,

            date: Date.now(),

            downloadUrl: data.downloadUrl
        });

    } else {

        console.warn(
            "displayPurchasedBeat() is not available"
        );
    }

    return data.downloadUrl;
}


// ============================================================
// HANDLE STRIPE PAYMENT RETURN
// ============================================================

async function handleBeatPaymentReturn() {

    const params = new URLSearchParams(
        window.location.search
    );

    const paymentId = params.get(
        "payment_intent"
    );

    const clientSecret = params.get(
        "payment_intent_client_secret"
    );

    if (!paymentId || !clientSecret) {
        return;
    }

    const storedPurchase = getPendingBeatPurchase();

    if (!storedPurchase) {

        console.warn(
            "No pending beat purchase found"
        );

        return;
    }

    if (beatPaymentReturnBusy) {
        return;
    }

    beatPaymentReturnBusy = true;

    try {

        if (storedPurchase.paymentId !== paymentId) {

            throw new Error(
                "Payment does not match pending purchase"
            );
        }

        const result = await stripe.retrievePaymentIntent(
            clientSecret
        );

        if (result.error) {

            throw new Error(
                result.error.message
            );
        }

        const paymentIntent = result.paymentIntent;

        if (paymentIntent?.status === "succeeded") {

            beatPaymentCompleted = true;

            await retrievePurchasedBeat(
                storedPurchase.file,
                storedPurchase.sellerEmail,
                storedPurchase.userEmail,
                paymentId
            );

            clearPendingBeatPurchase();

            resetBeatCheckoutUI();

            // Remove Stripe parameters only after fulfillment.
            const cleanUrl =
                window.location.pathname +
                window.location.hash;

            window.history.replaceState(
                {},
                "",
                cleanUrl
            );

            beatPaymentCompleted = false;

            alert(
                "Payment successful!"
            );

        } else {

            console.log(
                "Payment status:",
                paymentIntent?.status
            );

            setBeatPaymentError(
                "Payment status: " +
                (paymentIntent?.status || "unknown")
            );
        }

    } catch (error) {

        console.error(
            "Payment return error:",
            error
        );

        setBeatPaymentError(
            "Could not complete purchase retrieval. " +
            "Do not pay again. " +
            error.message
        );

    } finally {

        beatPaymentReturnBusy = false;
    }
}


// ============================================================
// CANCEL CHECKOUT
// ============================================================

function cancelBeatCheckout() {

    if (
        beatPaymentBusy ||
        beatCheckoutLoading ||
        beatPaymentCompleted ||
        beatPaymentReturnBusy
    ) {
        return;
    }

    const purchase = getPendingBeatPurchase();

    // Never erase recovery information after a payment
    // confirmation has been attempted.
    if (purchase?.confirmationStarted) {

        setBeatPaymentError(
            "Payment confirmation was started. " +
            "Please verify its status before starting " +
            "another purchase."
        );

        return;
    }

    closeBeatCheckout();

    clearPendingBeatPurchase();
}


// ============================================================
// INITIALIZE BEAT PAYMENT EVENTS
// ============================================================

function initializeBeatPayments() {

    const form = document.getElementById(
        "beatPaymentForm"
    );

    const cancelButton = document.getElementById(
        "cancelBeatPayment"
    );

    if (form) {

        form.addEventListener(
            "submit",
            confirmBeatPurchase
        );

    } else {

        console.warn(
            "beatPaymentForm not found"
        );
    }

    if (cancelButton) {

        cancelButton.addEventListener(
            "click",
            cancelBeatCheckout
        );

    } else {

        console.warn(
            "cancelBeatPayment not found"
        );
    }

    // Restore the payment return after Stripe redirects
    // the browser back to this page.
    handleBeatPaymentReturn();
}


// ============================================================
// START
// ============================================================

if (document.readyState === "loading") {

    document.addEventListener(
        "DOMContentLoaded",
        initializeBeatPayments,
        { once: true }
    );

} else {

    initializeBeatPayments();
}
