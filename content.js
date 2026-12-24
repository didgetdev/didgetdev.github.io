const BACKEND_URL = "https://magicbeats.onrender.com";
  
async function loadBeats() {
    try {

        const email = sessionStorage.getItem("userEmail");

        if (!email) {
            console.error("User is not logged in");
            return;
        }

        const response = await fetch(
            BACKEND_URL + "/wav/listWavs",
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    email: "didgetbeats@gmail.com",
                    userEmail: email
                })
            }
        );

        if (!response.ok) {
            throw new Error("Failed to load beats");
        }

        const data = await response.json();

        displayBeats(data.beats);

    } catch (error) {

        console.error("Error loading beats:", error);

    }
}