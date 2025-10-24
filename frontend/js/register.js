const form = document.getElementById("registerForm");
const msg = document.getElementById("msg");

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const username = document.getElementById("username").value;
  const password = document.getElementById("password").value;

  try {
    const res = await fetch("http://localhost:3000/api/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    });

    const data = await res.json();

    if (data.success) {
      msg.textContent = "✅ Registration successful! Redirecting to login...";
      setTimeout(() => (window.location.href = "login.html"), 1000);
    } else {
      msg.textContent = "❌ " + (data.error || "Registration failed");
    }
  } catch (err) {
    msg.textContent = "❌ Network error";
  }
});
