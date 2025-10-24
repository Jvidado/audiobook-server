// main.js

const library = document.getElementById("library");
const player = document.getElementById("audioPlayer");
const title = document.getElementById("currentTitle");

const usernameDisplay = document.getElementById("usernameDisplay");
const logoutBtn = document.getElementById("logoutBtn");

// Fetch JWT token
const token = localStorage.getItem("token");

// Redirect to login if no token
if (!token) {
  window.location.href = "login.html";
}

// Logout button
if (logoutBtn) {
  logoutBtn.onclick = () => {
    localStorage.removeItem("token");
    window.location.href = "login.html";
  };
}

// Load username from backend
async function loadProfile() {
  try {
    const res = await fetch("http://localhost:3000/api/profile", {
      headers: { Authorization: `Bearer ${token}` }
    });
    const data = await res.json();
    if (res.status === 200 && usernameDisplay) {
      usernameDisplay.textContent = data.message; // "Hello username"
    }
  } catch (err) {
    console.error("Failed to load profile:", err);
  }
}

// Load audiobooks from backend
async function loadAudiobooks() {
  try {
    const res = await fetch("http://localhost:3000/api/audiobooks", {
      headers: { Authorization: `Bearer ${token}` }
    });
    const books = await res.json();

    // Clear previous library
    library.innerHTML = "";

    books.forEach(book => {
      const div = document.createElement("div");
      div.className = "book";
      div.textContent = book.title;
      div.onclick = () => playBook(book);
      library.appendChild(div);
    });
  } catch (err) {
    console.error("Failed to load audiobooks:", err);
  }
}

// Play a selected book and save/restore progress
async function playBook(book) {
  title.textContent = book.title;
  player.src = "http://localhost:3000" + book.file;

  // Load progress from backend
  try {
    const res = await fetch(`http://localhost:3000/api/progress/${book.id}`, {
      headers: { Authorization: "Bearer " + token }
    });
    const data = await res.json();
    if (data.position) player.currentTime = data.position;
  } catch (err) {
    console.warn("No previous progress found:", err);
  }

  player.play();

  // Save progress as user listens
  player.ontimeupdate = async () => {
    try {
      await fetch("http://localhost:3000/api/progress", {
        method: "POST",
        headers: { 
          "Content-Type": "application/json",
          Authorization: "Bearer " + token 
        },
        body: JSON.stringify({ bookId: book.id, position: player.currentTime })
      });
    } catch (err) {
      console.error("Failed to save progress:", err);
    }
  };
}

// Initialize
loadProfile();
loadAudiobooks();



