import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getFirestore,
  collection,
  getDocs,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  Timestamp,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

// ---------------- Firebase Config ----------------
const firebaseConfig = {
  apiKey: "AIzaSyD-WY2pJ_JIU0bKpAgxUvZQboaKCGiezMc",
  authDomain: "embmextensionpasswords.firebaseapp.com",
  projectId: "embmextensionpasswords",
  storageBucket: "embmextensionpasswords.firebasestorage.app",
  messagingSenderId: "966007384257",
  appId: "1:966007384257:web:1a64c1b8479696148fcc40",
  measurementId: "G-MSH6R64QJ4",
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const usersCollection = collection(db, "extensions");

// ---------------- DOM Elements ----------------
const tableBody = document.getElementById("userTableBody");
const addBtn = document.getElementById("addUser");
const saveBtn = document.getElementById("saveEdit");
const cancelBtn = document.getElementById("cancelEdit");
const searchInput = document.getElementById("searchInput");
const statusFilter = document.getElementById("statusFilter");

const nameInput = document.getElementById("extension_name");
const passInput = document.getElementById("password");
const validityInput = document.getElementById("validity_period");
const isUsedSelect = document.getElementById("isUsed");

let editId = null;
let usersCache = [];

// ---------------- Utilities ----------------
function formatDate(date) {
  const d = new Date(date);
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  const year = d.getFullYear();
  return `${month}/${day}/${year}`;
}

// ---------------- Fetch + Render ----------------
async function fetchUsers() {
  tableBody.innerHTML = "<tr><td colspan='7'>Loading...</td></tr>";
  const snapshot = await getDocs(usersCollection);
  usersCache = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));

  // ✅ Sort newest first (based on Firestore's internal timestamp)
  usersCache.sort((a, b) => {
    const dateA = a.valid_until?.toDate ? a.valid_until.toDate() : new Date(0);
    const dateB = b.valid_until?.toDate ? b.valid_until.toDate() : new Date(0);
    return dateB - dateA;
  });

  renderTable(usersCache);
}

// Render users into table
function renderTable(users) {
  if (users.length === 0) {
    tableBody.innerHTML = "<tr><td colspan='7'>No users found</td></tr>";
    return;
  }

  tableBody.innerHTML = "";
  users.forEach(u => {
    const activatedBy = u.activated_by?.trim() || "—";
    const validityDays = u.validity_period ? `${u.validity_period} Days` : "—";

    const validUntilDate = u.valid_until?.toDate ? u.valid_until.toDate() : null;
    const isExpired = validUntilDate && validUntilDate < new Date();
    const validClass = isExpired ? "valid-red" : "valid-green";
    const validText = validUntilDate ? formatDate(validUntilDate) : "—";

    const row = document.createElement("tr");
    row.innerHTML = `
      <td>${u.extension_name || ""}</td>
      <td>${u.password || ""}</td>
      <td>${activatedBy}</td>
      <td>${validityDays}</td>
      <td class="${validClass}">${validText}</td>
      <td>${u.isUsed ? "True" : "False"}</td>
      <td>
        <button class="btn edit-btn" data-id="${u.id}">Edit</button>
        <button class="btn delete-btn" data-id="${u.id}">Delete</button>
      </td>
    `;
    tableBody.appendChild(row);
  });

  // Event bindings
  document.querySelectorAll(".edit-btn").forEach(btn =>
    btn.addEventListener("click", e => startEdit(e.target.dataset.id))
  );
  document.querySelectorAll(".delete-btn").forEach(btn =>
    btn.addEventListener("click", e => deleteUser(e.target.dataset.id))
  );
}

// ---------------- Search + Filter ----------------
function applyFilters() {
  let filtered = [...usersCache];

  const searchTerm = searchInput.value.trim().toLowerCase();
  if (searchTerm) {
    filtered = filtered.filter(
      u =>
        u.extension_name?.toLowerCase().includes(searchTerm) ||
        u.password?.toLowerCase().includes(searchTerm)
    );
  }

  const status = statusFilter.value;
  if (status !== "all") {
    filtered = filtered.filter(u => {
      const validUntilDate = u.valid_until?.toDate ? u.valid_until.toDate() : null;
      const expired = validUntilDate && validUntilDate < new Date();
      return status === "expired" ? expired : !expired;
    });
  }

  renderTable(filtered);
}

searchInput.addEventListener("input", applyFilters);
statusFilter.addEventListener("change", applyFilters);

// ---------------- CRUD ----------------
addBtn.addEventListener("click", async () => {
  const name = nameInput.value.trim();
  const pass = passInput.value.trim();
  const validity = Number(validityInput.value.trim());
  const isUsed = isUsedSelect.value === "true";

  if (!name || !pass || !validity) {
    alert("Please fill in all required fields.");
    return;
  }

  const validUntilDate = new Date(Date.now() + validity * 24 * 60 * 60 * 1000);

  const docRef = await addDoc(usersCollection, {
    extension_name: name,
    password: pass,
    activated_by: "",
    validity_period: validity,
    valid_until: Timestamp.fromDate(validUntilDate),
    isUsed,
    created_at: Timestamp.now(),
  });

  // ✅ Add to top instantly
  const newUser = {
    id: docRef.id,
    extension_name: name,
    password: pass,
    activated_by: "",
    validity_period: validity,
    valid_until: Timestamp.fromDate(validUntilDate),
    isUsed,
  };

  usersCache.unshift(newUser); // add to top
  renderTable(usersCache);

  resetForm();
});

// Edit existing record
function startEdit(id) {
  editId = id;
  const user = usersCache.find(u => u.id === id);
  nameInput.value = user.extension_name;
  passInput.value = user.password;
  validityInput.value = user.validity_period;
  isUsedSelect.value = user.isUsed ? "true" : "false";

  addBtn.style.display = "none";
  saveBtn.style.display = "inline-block";
  cancelBtn.style.display = "inline-block";
}

saveBtn.addEventListener("click", async () => {
  if (!editId) return;

  const validity = Number(validityInput.value.trim());
  const validUntilDate = new Date(Date.now() + validity * 24 * 60 * 60 * 1000);
  const docRef = doc(db, "extensions", editId);

  await updateDoc(docRef, {
    extension_name: nameInput.value.trim(),
    password: passInput.value.trim(),
    validity_period: validity,
    valid_until: Timestamp.fromDate(validUntilDate),
    isUsed: isUsedSelect.value === "true",
  });

  resetForm();
  fetchUsers();
});

// Delete user
async function deleteUser(id) {
  if (confirm("Are you sure you want to delete this user?")) {
    await deleteDoc(doc(db, "extensions", id));
    usersCache = usersCache.filter(u => u.id !== id);
    renderTable(usersCache);
  }
}

function resetForm() {
  nameInput.value = "";
  passInput.value = "";
  validityInput.value = "";
  isUsedSelect.value = "false";
  editId = null;
  addBtn.style.display = "inline-block";
  saveBtn.style.display = "none";
  cancelBtn.style.display = "none";
}

cancelBtn.addEventListener("click", resetForm);
fetchUsers();
