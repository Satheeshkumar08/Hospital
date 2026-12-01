/**
 * Cloud Hospital Management System (CloudHMS)
 * Role-Based Access Control (RBAC) & Cognito Session Simulator
 */

const Auth = {
  // Demo users representing the three Cognito groups
  users: {
    Receptionist: {
      id: "usr-rec-01",
      name: "Sarah Jenkins",
      email: "reception@stjude.demo",
      role: "Receptionist",
      cognitoGroup: "Cognito-Receptionists",
      description: "Frontdesk Coordinator - Registration & Scheduling"
    },
    Doctor: {
      id: "usr-doc-02",
      name: "Dr. Sarah Connor, MD",
      email: "sconnor@stjude.demo",
      role: "Doctor",
      cognitoGroup: "Cognito-Doctors",
      description: "Attending Cardiologist - Medical Records Access"
    },
    Administrator: {
      id: "usr-adm-03",
      name: "Marcus Wright",
      email: "admin@stjude.demo",
      role: "Administrator",
      cognitoGroup: "Cognito-Admins",
      description: "Hospital Operations & AWS Cloud Administrator"
    }
  },

  // Default active user is Receptionist
  currentUser: null,

  init() {
    const savedRole = localStorage.getItem("cloudhms_demo_role") || "Receptionist";
    this.setRole(savedRole, false);
  },

  getRole() {
    return this.currentUser ? this.currentUser.role : "Receptionist";
  },

  getUser() {
    return this.currentUser;
  },

  setRole(roleName, showToast = true) {
    if (!this.users[roleName]) {
      console.warn("Invalid role requested:", roleName);
      roleName = "Receptionist";
    }

    this.currentUser = this.users[roleName];
    localStorage.setItem("cloudhms_demo_role", roleName);

    // Update UI Elements
    this.updateRoleUI();

    // Re-evaluate permission locks across active views
    App.applyRolePermissions();

    if (showToast) {
      App.showToast(`Switched active role to: ${roleName}`, "info");
    }

    // Close dropdown menu if open
    const menu = document.getElementById("role-menu");
    if (menu) menu.classList.add("hidden");
  },

  updateRoleUI() {
    const role = this.getRole();
    const user = this.getUser();

    // Update Header Badges
    const nameEl = document.getElementById("current-user-name");
    const badgeEl = document.getElementById("current-role-badge");
    const bannerEl = document.getElementById("role-banner");

    if (nameEl) nameEl.textContent = user.name;

    if (badgeEl) {
      badgeEl.textContent = role;
      badgeEl.className = "role-badge";
      if (role === "Receptionist") badgeEl.classList.add("role-receptionist");
      if (role === "Doctor") badgeEl.classList.add("role-doctor");
      if (role === "Administrator") badgeEl.classList.add("role-admin");
    }

    // Update Top Context Banner
    if (bannerEl) {
      let bannerBg = "bg-blue-50 border-blue-200 text-blue-900";
      let icon = "👩‍💼";
      let perms = "Permitted: Register patients, book appointments, update schedules.";

      if (role === "Doctor") {
        bannerBg = "bg-emerald-50 border-emerald-200 text-emerald-900";
        icon = "🩺";
        perms = "Permitted: Access HIPAA-protected S3 medical records, view assigned appointments.";
      } else if (role === "Administrator") {
        bannerBg = "bg-purple-50 border-purple-200 text-purple-900";
        icon = "🛡️";
        perms = "Permitted: Manage doctor rosters, configure hospital settings, view CloudWatch audit logs.";
      }

      bannerEl.className = `mb-6 p-4 rounded-xl border flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-xs ${bannerBg}`;
      bannerEl.innerHTML = `
        <div class="flex items-center space-x-3">
          <span class="text-2xl">${icon}</span>
          <div>
            <div class="flex items-center space-x-2">
              <strong class="text-xs uppercase tracking-wider font-bold">Current Active Context: ${user.name}</strong>
              <span class="text-[10px] bg-white px-2 py-0.5 rounded font-mono font-semibold">${user.cognitoGroup}</span>
            </div>
            <p class="text-xs opacity-90 mt-0.5">${perms}</p>
          </div>
        </div>
        <div class="text-xs font-semibold underline cursor-pointer text-current" onclick="Auth.openLoginModal()">
          Simulate Different Account
        </div>
      `;
    }
  },

  openLoginModal() {
    const modal = document.getElementById("modal-login");
    if (modal) modal.classList.remove("hidden");
  },

  closeLoginModal() {
    const modal = document.getElementById("modal-login");
    if (modal) modal.classList.add("hidden");
  }
};
