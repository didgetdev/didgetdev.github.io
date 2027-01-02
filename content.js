// Magic Beats content.js
const BEAT_SELLER_EMAIL='didgetbeats@gmail.com';
const PENDING_BEAT_PURCHASE_KEY='pendingBeatPurchase';
let beatCheckoutElements=null,beatPaymentElement=null,currentBeatPurchase=null;
let beatPaymentBusy=false,beatCheckoutLoading=false,beatPaymentCompleted=false,beatPaymentReturnBusy=false;
function getBeatUserEmail(){
    return sessionStorage.getItem('userEmail')
}
function getPendingBeatPurchase(){
    const s=sessionStorage.getItem(PENDING_BEAT_PURCHASE_KEY);
    if(!s)return null;
    try{
        return JSON.parse(s)
    }
    catch(e){
        console.error('Invalid pending purchase',e);
        return null
    }
}
function savePendingBeatPurchase(p){
    sessionStorage.setItem(PENDING_BEAT_PURCHASE_KEY,JSON.stringify(p))
}
function clearPendingBeatPurchase(){
    sessionStorage.removeItem(PENDING_BEAT_PURCHASE_KEY)
}
function setBeatPaymentError(m){
    const e=document.getElementById('beatPaymentError');
    if(e)e.textContent=m
}
async function beatPost(endpoint,body){
    const r=await fetch(BACKEND_URL+endpoint,{
        method:'POST',credentials:'include',headers:{
            'Content-Type':'application/json'
        }
        ,body:JSON.stringify(body)
    }
    );
    const text=await r.text();
    let d;
    try{
        d=JSON.parse(text)
    }
    catch(e){
        throw Error('Invalid server response ('+r.status+')')
    }
    
    if(!r.ok||!d.success) {
        throw new Error(d.error || "Server request failed");
    }
    return d;
}
async function loadBeats() {

    const container = document.getElementById("beatsContainer");

    if (!container) {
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
        
        const usersData = await beatPost(
            "/account/listUsers",
            {
                email: userEmail
            }
        );

        if (!Array.isArray(usersData.users)) {
            throw new Error("Invalid users list");
        }
        
        const results = await Promise.allSettled(

            usersData.users.map(async sellerEmail => {

                const data = await beatPost(
                    "/wav/listWavs",
                    {
                        email: sellerEmail,
                        emailUser: userEmail
                    }
                );

                return {
                    sellerEmail: sellerEmail,
                    files: data.files
                };
            })
        );
        
        const allBeats = [];

        results.forEach(result => {

            if (result.status !== "fulfilled") {

                console.warn(
                    "Could not load seller beats:",
                    result.reason
                );

                return;
            }

            const { sellerEmail, files } = result.value;

            if (!Array.isArray(files)) {
                return;
            }

            files.forEach(file => {
                if (file.purchased === true) {
                    return;
                }

                allBeats.push({
                    ...file,
                    sellerEmail: sellerEmail
                });
            });
        });
        displayBeats(
            allBeats,
            null,
            userEmail
        );

    } catch (error) {

        console.error("Error loading beats:", error);

        container.textContent =
            "Could not load beats.";
    }
}

function displayBeats(files, sellerEmail, userEmail) {

    const container = document.getElementById('beatsContainer');

    if (!container) {
        return;
    }

    container.replaceChildren();

    if (!Array.isArray(files) || !files.length) {

        container.textContent = 'No beats available.';
        return;
    }

    const availableFiles = files
    .filter(file => file.purchased !== true)
    .sort((a, b) => Number(b.date) - Number(a.date));

    if (!availableFiles.length) {

        container.textContent = 'No beats available.';
        return;
    }

    availableFiles.forEach(file => {

        const beatSellerEmail = file.sellerEmail || sellerEmail;

        if (
            !file.filename ||
            !file.bmpStored ||
            !beatSellerEmail
        ) {
            return;
        }

        const card = document.createElement('div');
        card.className = 'beat-card';

        const storedName =
            file.storedName ||
            beatSellerEmail + '__' + file.filename;

        // New 30-second preview endpoint
        const previewUrl =
            BACKEND_URL +
            '/wav/stream-preview/' +
            encodeURIComponent(storedName) +
            '?email=' +
            encodeURIComponent(userEmail);

        // Existing BMP endpoint
        const bmpUrl =
            BACKEND_URL +
            '/wav/stream-bmp/' +
            encodeURIComponent(file.bmpStored) +
            '?email=' +
            encodeURIComponent(userEmail);

        const image = document.createElement('img');

        image.src = bmpUrl;
        image.className = 'beat-image';
        image.alt = file.filename;
        image.loading = 'lazy';

        card.append(image);

        const details = [
            file.filename,
            file.genre || '',
            file.duration || '',
            Number.isFinite(Number(file.price))
                ? '$' + Number(file.price).toFixed(2)
                : 'Price unavailable'
        ];

        for (const text of details) {

            const p = document.createElement('p');
            p.textContent = text;

            card.append(p);
        }

        // Preview audio
        const audio = document.createElement('audio');

        audio.controls = true;
        audio.preload = 'none';

        let previewFinished = false;

        audio.src = previewUrl;

        audio.addEventListener('error', () => {
           alert("Insufficient streaming time available");
        });

        // Pause other beats when playback starts
audio.addEventListener('play', () => {

    document.querySelectorAll('.beat-card audio')
        .forEach(other => {
            if (other !== audio) {
                other.pause();
            }
        });
});

// Preview finished
audio.addEventListener('ended', () => {

    previewFinished = true;

    audio.pause();

    audio.load();
});

// Restart preview when user presses Play again
audio.addEventListener('play', () => {

    if (previewFinished) {

        previewFinished = false;

        audio.load();

        audio.play().catch(error => {
            console.error('Preview restart failed:', error);
        });
    }
});

// Handle streaming errors
audio.addEventListener('error', () => {

    console.error('Preview playback error:', audio.error);

    alert('Unable to play preview. Check your streaming time.');
});

        card.append(audio);

        // Purchase button
        const button = document.createElement('button');

        button.className = 'buy-beat-button';
        button.textContent = 'Buy Beat';

        button.disabled =
            !Number.isFinite(Number(file.price)) ||
            Number(file.price) < 50;

        button.addEventListener('click', async () => {

            if (
                beatPaymentBusy ||
                beatCheckoutLoading ||
                beatPaymentReturnBusy
            ) {
                return;
            }

            button.disabled = true;
            button.textContent = 'Processing...';

            try {

                await buyBeat(
                    file,
                    beatSellerEmail,
                    userEmail
                );

            } catch (error) {

                alert(
                    'Could not open checkout: ' +
                    error.message
                );

            } finally {

                button.disabled =
                    !Number.isFinite(Number(file.price)) ||
                    Number(file.price) < 50;

                button.textContent = 'Buy Beat';
            }
        });

        card.append(button);

        container.append(card);
    });
}
function resetBeatCheckoutUI(){
    if(beatPaymentElement){
        beatPaymentElement.unmount();
        beatPaymentElement=null
    }
    beatCheckoutElements=null;
    currentBeatPurchase=null;
    document.getElementById('beatCheckout').hidden=true;
    setBeatPaymentError('')
}
function closeBeatCheckout(){
    if(beatPaymentBusy||beatCheckoutLoading||beatPaymentCompleted||beatPaymentReturnBusy)return;
    resetBeatCheckoutUI()
}
async function buyBeat(file, sellerEmail, userEmail) {

    if (
        beatPaymentBusy ||
        beatCheckoutLoading ||
        beatPaymentReturnBusy
    ) {
        return;
    }

    if (beatPaymentCompleted) {
        throw Error('Previous payment is still being fulfilled.');
    }

    if (sessionStorage.getItem(PENDING_BEAT_PURCHASE_KEY)) {
        throw Error(
            'You have a pending purchase. Resolve it before starting another.'
        );
    }

    beatCheckoutLoading = true;

    let paymentCreated = false;

    try {

        resetBeatCheckoutUI();

        if (!file?.filename || !sellerEmail || !userEmail) {
            throw Error('Missing purchase information');
        }

        const amount = Math.round(Number(file.price) * 100);

        if (
            !Number.isSafeInteger(amount) ||
            amount < 5000
        ) {
            throw Error('Invalid beat price');
        }

        const customer = await beatPost(
            '/payment/getCustomerId',
            {
                email: userEmail
            }
        );

        if (!customer.customerId) {
            throw Error('Missing customer ID');
        }

        const payment = await beatPost(
            '/payment/paymentIntent',
            {
                customerId: customer.customerId,
                amount,
                email: userEmail,
                seller: sellerEmail,
                filename: file.filename
            }
        );

        if (!payment.clientSecret || !payment.paymentId) {
            throw Error('Missing checkout credentials');
        }

        currentBeatPurchase = {
            file: {
                filename: file.filename,
                price: file.price
            },
            sellerEmail,
            userEmail,
            paymentId: payment.paymentId,
            confirmationStarted: false
        };

        savePendingBeatPurchase(currentBeatPurchase);

        paymentCreated = true;

        const opts = {
            clientSecret: payment.clientSecret,
            appearance: {
                theme: 'night'
            }
        };

        if (payment.customerSessionClientSecret) {
            opts.customerSessionClientSecret =
                payment.customerSessionClientSecret;
        }

        beatCheckoutElements = stripe.elements(opts);

        beatPaymentElement = beatCheckoutElements.create(
            'payment',
            {
                layout: 'accordion'
            }
        );

        document.getElementById('checkoutBeatName').textContent =
            file.filename + ' - $' + Number(file.price).toFixed(2);

        document.getElementById('beatCheckout').hidden = false;

        beatPaymentElement.mount('#beatPaymentElement');

        document.getElementById('beatCheckout').scrollIntoView({
            behavior: 'smooth',
            block: 'start'
        });

    } catch (e) {

        resetBeatCheckoutUI();

        if (!paymentCreated) {
            clearPendingBeatPurchase();
        }

        throw e;

    } finally {

        beatCheckoutLoading = false;
    }
}
const STREAMING_PACKAGES = {
    1200: 499,
    2500: 899,
    5000: 1499
};

let streamingElements = null;
let streamingPaymentElement = null;
let streamingPaymentId = null;
let streamingSeconds = 0;
let streamingCheckoutBusy = false;
let streamingCheckoutElements = null;

async function buyStreamingTime(seconds) {

    if (streamingCheckoutBusy) return;

    const amount = STREAMING_PACKAGES[seconds];

    if (!amount) {
        throw Error("Invalid streaming package");
    }

    const email = sessionStorage.getItem("userEmail");

    if (!email) {
        alert("Please sign in first");
        return;
    }

    streamingCheckoutBusy = true;

    try {

        const customer = await post(
            "/payment/getCustomerId",
            { email }
        );

        if (!customer.customerId) {
            throw Error("Customer ID missing");
        }

        const payment = await post(
            "/payment/paymentIntent",
            {
                customerId: customer.customerId,
                amount,
                email,
                seller: null,
                filename: null
            }
        );

        if (!payment.clientSecret || !payment.paymentId) {
            throw Error("Payment information missing");
        }

        streamingPaymentId = payment.paymentId;
        streamingSeconds = seconds;

        // Clear previous Payment Element
        if (streamingPaymentElement) {
            streamingPaymentElement.destroy();
        }

        const options = {
            clientSecret: payment.clientSecret,
            appearance: {
                theme: "night"
            }
        };

        if (payment.customerSessionClientSecret) {
            options.customerSessionClientSecret =
                payment.customerSessionClientSecret;
        }

        streamingElements = stripe.elements(options);

        streamingPaymentElement =
            streamingElements.create("payment", {
                layout: "accordion"
            });

        document.getElementById("streamingCheckout").hidden = false;

        streamingPaymentElement.mount(
            "#streamingPaymentElement"
        );

    } catch (error) {

        document.getElementById("streamingPaymentError").textContent =
            error.message;

    } finally {

        streamingCheckoutBusy = false;
    }
}
document.getElementById("streamingPaymentForm")
    .addEventListener("submit", async event => {

        event.preventDefault();

        if (streamingCheckoutBusy || !streamingElements) {
            return;
        }

        streamingCheckoutBusy = true;

        try {

            const result = await stripe.confirmPayment({
                elements: streamingElements,

                confirmParams: {
                    return_url: window.location.href
                },

                redirect: "if_required"
            });

            if (result.error) {
                throw Error(result.error.message);
            }

            if (result.paymentIntent?.status === "succeeded") {
                await completeStreamingPurchase(
                    result.paymentIntent.id
                );
            }

        } catch (error) {

            document.getElementById("streamingPaymentError").textContent =
                error.message;

        } finally {

            streamingCheckoutBusy = false;
        }
});
async function completeStreamingPurchase(paymentId) {
    const email = sessionStorage.getItem("userEmail");

    if (!email) {
        throw Error("User not logged in");
    }
    
    const result = await post(
        "/account/setTotalStreamTime",
        {
            email,
            paymentId
        }
    );

    if (!result.success) {
        throw Error(
            result.error || "Could not complete purchase"
        );
    }

    sessionStorage.setItem(
        "totalStreamTime",
        String(result.totalStreamTime)
    );

    sessionStorage.setItem(
        "streamTime",
        String(result.streamTime)
    );

    updateStreamingDisplay();

    closeStreamingCheckout();

    alert(
        result.alreadyCredited
            ? "Streaming time already added!"
            : "Streaming time added successfully!"
    );
}
function closeStreamingCheckout() {

    // Hide checkout
    const checkout = document.getElementById("streamingCheckout");

    if (checkout) {
        checkout.hidden = true;
    }

    // Clear payment error
    const error = document.getElementById("streamingPaymentError");

    if (error) {
        error.textContent = "";
    }

    // Remove Stripe Payment Element
    if (streamingPaymentElement) {

        streamingPaymentElement.unmount();
        streamingPaymentElement = null;
    }

    // Clear Stripe Elements instance
    streamingCheckoutElements = null;
}
async function fetchStreamingTime() {

    const email = sessionStorage.getItem("userEmail");

    if (!email) {
        console.error("User not logged in");
        return;
    }

    try {

        const response = await fetch(
            BACKEND_URL + "/account/getUser",
            {
                method: "POST",

                headers: {
                    "Content-Type": "application/json"
                },

                body: JSON.stringify({
                    email
                })
            }
        );

        const data = await response.json();

        if (!response.ok || !data.success || !data.exists) {
            throw new Error(
                data.error || "Unable to retrieve streaming time"
            );
        }

        // Save latest values
        sessionStorage.setItem(
            "totalStreamTime",
            String(data.totalStreamTime ?? 0)
        );

        sessionStorage.setItem(
            "streamTime",
            String(data.streamTime ?? 0)
        );

        // Update HTML
        updateStreamingDisplay();

    } catch (error) {

        console.error(
            "Failed to update streaming time:",
            error
        );
    }
}

async function fetchStreamingTime() {

    const email = sessionStorage.getItem("userEmail");

    if (!email) {
        console.error("User not logged in");
        return;
    }

    try {

        const response = await fetch(
            BACKEND_URL + "/account/getUser",
            {
                method: "POST",

                headers: {
                    "Content-Type": "application/json"
                },

                body: JSON.stringify({
                    email
                })
            }
        );

        const data = await response.json();

        if (!response.ok || !data.success || !data.exists) {
            throw new Error(
                data.error || "Unable to retrieve streaming time"
            );
        }

        // Save latest values
        sessionStorage.setItem(
            "totalStreamTime",
            String(data.totalStreamTime ?? 0)
        );

        sessionStorage.setItem(
            "streamTime",
            String(data.streamTime ?? 0)
        );

        // Update HTML
        updateStreamingDisplay();

    } catch (error) {

        console.error(
            "Failed to update streaming time:",
            error
        );
    }
}

async function retrievePurchasedBeat(file, sellerEmail, buyerEmail, paymentId) {
    if (!file?.filename || !sellerEmail || !buyerEmail || !paymentId) {
        throw Error("Missing fulfillment information");
    }

    // STEP 1: Complete purchase
    const d = await beatPost("/payment/purchaseWav", {
        sellerEmail,
        buyerEmail,
        filename: file.filename,
        paymentId
    });

    if (!d.downloadUrl) {
        throw Error("Download not ready");
    }

    // STEP 2: Pay external sellers only
    if (
        sellerEmail.trim().toLowerCase() !==
        BEAT_SELLER_EMAIL.trim().toLowerCase()
    ) {
        try {
            // STEP 3: Transfer seller's share
            const payout = await beatPost(
                "/payment/paySellerWebsite",
                {
                    paymentId
                }
            );

            if (payout.success === false) {
                throw Error(payout.error || "Seller payout failed");
            }

            console.log(
                payout.pending
                    ? "Seller payout pending"
                    : payout.skipped
                        ? "Seller payout skipped"
                        : "Seller transfer completed"
            );

        } catch (error) {
            console.error("Seller payout failed:", error);
        }
    }

    return d.downloadUrl;
}
async function refreshPurchasedAfterPayment(){
    if(typeof loadPurchasedContent==='function'&&loggedInEmail&& !document.getElementById('purchasedContent').hidden)await loadPurchasedContent()
}
async function confirmBeatPurchase(event){
    event.preventDefault();
    if(beatPaymentBusy||beatPaymentCompleted||beatPaymentReturnBusy||!beatCheckoutElements||!currentBeatPurchase)return;
    beatPaymentBusy=true;
    const button=document.getElementById('confirmBeatPayment');
    button.disabled=true;
    button.textContent='Processing...';
    setBeatPaymentError('');
    let succeeded=false;
    try{
        currentBeatPurchase.confirmationStarted=true;
        savePendingBeatPurchase(currentBeatPurchase);
        const result=await stripe.confirmPayment({
            elements:beatCheckoutElements,confirmParams:{
                return_url:location.origin+location.pathname
            }
            ,redirect:'if_required'
        }
        );
        if(result.error){
            currentBeatPurchase.confirmationStarted=false;
            savePendingBeatPurchase(currentBeatPurchase);
            throw Error(result.error.message)
        }
        if(result.paymentIntent?.status==='succeeded'){
            succeeded=true;
            beatPaymentCompleted=true;
            const purchase=currentBeatPurchase;
            await retrievePurchasedBeat(purchase.file,purchase.sellerEmail,purchase.userEmail,result.paymentIntent.id);
            clearPendingBeatPurchase();
            resetBeatCheckoutUI();
            beatPaymentCompleted=false;
            await refreshPurchasedAfterPayment();
            alert('Payment successful!')
        }
        else{
            setBeatPaymentError('Payment status: '+(result.paymentIntent?.status||'unknown')+'. Do not start another checkout until resolved.')
        }
    }
    catch(e){
        console.error('Beat payment error',e);
        setBeatPaymentError(succeeded?'Payment succeeded but fulfillment failed. Do not pay again. Contact support.':e.message)
    }
    finally{
        beatPaymentBusy=false;
        button.disabled=beatPaymentCompleted;
        button.textContent=beatPaymentCompleted?'Payment Received':'Pay Now'
    }
}
async function handleBeatPaymentReturn(){
    const params=new URLSearchParams(location.search),paymentId=params.get('payment_intent'),secret=params.get('payment_intent_client_secret');
    if(!paymentId||!secret)return;
    const purchase=getPendingBeatPurchase();
    if(!purchase){
        console.warn('Pending purchase not found');
        return
    }
    if(beatPaymentReturnBusy)return;
    beatPaymentReturnBusy=true;
    try{
        if(purchase.paymentId!==paymentId)throw Error('Payment ID does not match purchase');
        const result=await stripe.retrievePaymentIntent(secret);
        if(result.error)throw Error(result.error.message);
        if(result.paymentIntent?.status==='succeeded'){
            beatPaymentCompleted=true;
            await retrievePurchasedBeat(purchase.file,purchase.sellerEmail,purchase.userEmail,paymentId);
            clearPendingBeatPurchase();
            resetBeatCheckoutUI();
            history.replaceState({
            }
            ,'',location.pathname+location.hash);
            beatPaymentCompleted=false;
            await refreshPurchasedAfterPayment();
            alert('Payment successful!')
        }
        else setBeatPaymentError('Payment status: '+(result.paymentIntent?.status||'unknown'))
    }
    catch(e){
        console.error('Payment return error',e);
        setBeatPaymentError('Could not retrieve purchase. Do not pay again: '+e.message)
    }
    finally{
        beatPaymentReturnBusy=false
    }
}
function cancelBeatCheckout(){
    if(beatPaymentBusy||beatCheckoutLoading||beatPaymentCompleted||beatPaymentReturnBusy)return;
    const p=getPendingBeatPurchase();
    if(p?.confirmationStarted){
        setBeatPaymentError('Payment confirmation was started. Verify its status before canceling.');
        return
    }
    closeBeatCheckout();
    clearPendingBeatPurchase()
}
function initializeBeatPayments(){
    document.getElementById('beatPaymentForm')?.addEventListener('submit',confirmBeatPurchase);
    document.getElementById('cancelBeatPayment')?.addEventListener('click',cancelBeatCheckout);
    handleBeatPaymentReturn()
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',initializeBeatPayments,{
    once:true
}
);
else initializeBeatPayments();
