/**
 * Cloud Hospital Management System (CloudHMS)
 * Main Application Logic & View Routing (Integrated with REST API Backend)
 */

const App = {
  activeView: "dashboard",
  patients: [],
  doctors: [],
  appointments: [],
  medical_records: [],

  async init() {
    // 1. Initialize Auth
    Auth.init();

    // 2. Setup Navigation Event Listeners
    this.setupNavigation();

    // 3. Setup Dropdown Toggles
    this.setupDropdowns();

    // 4. Set Default Date Picker Values (Today/Tomorrow)
    this.setupDatePickers();

    // 5. Initialize API connection probe
    if (typeof Api !== 'undefined') {
      await Api.init();
    }

    // 6. Fetch initial data from Backend REST API
    await this.fetchAndRenderAll();

    // 7. Navigate to default view
    this.navigateTo(this.activeView);
  },

  setupNavigation() {
    // Desktop Nav Buttons
    document.querySelectorAll(".nav-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        const view = btn.getAttribute("data-view");
        this.navigateTo(view);
      });
    });

    // Mobile Nav Buttons
    document.querySelectorAll(".mobile-nav-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        const view = btn.getAttribute("data-view");
        this.navigateTo(view);
      });
    });
  },

  setupDropdowns() {
    const switcherBtn = document.getElementById("role-switcher-btn");
    const roleMenu = document.getElementById("role-menu");

    if (switcherBtn && roleMenu) {
      switcherBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        roleMenu.classList.toggle("hidden");
      });

      document.addEventListener("click", (e) => {
        if (!roleMenu.contains(e.target) && !switcherBtn.contains(e.target)) {
          roleMenu.classList.add("hidden");
        }
      });
    }
  },

  setupDatePickers() {
    const today = new Date().toISOString().split("T")[0];
    const apptDateInput = document.getElementById("appt-date");
    if (apptDateInput) {
      apptDateInput.min = today;
      apptDateInput.value = today;
    }
  },

  navigateTo(viewName) {
    this.activeView = viewName;

    // Update Nav Buttons Active Class
    document.querySelectorAll(".nav-btn").forEach(btn => {
      if (btn.getAttribute("data-view") === viewName) {
        btn.classList.add("active");
      } else {
        btn.classList.remove("active");
      }
    });

    document.querySelectorAll(".mobile-nav-btn").forEach(btn => {
      if (btn.getAttribute("data-view") === viewName) {
        btn.classList.add("active");
      } else {
        btn.classList.remove("active");
      }
    });

    // Hide all view panels
    document.querySelectorAll(".view-panel").forEach(panel => {
      panel.classList.add("hidden");
    });

    // Show target view panel
    const targetPanel = document.getElementById(`view-${viewName}`);
    if (targetPanel) {
      targetPanel.classList.remove("hidden");
    }

    // Apply specific view permissions
    this.applyRolePermissions();
  },

  applyRolePermissions() {
    const currentRole = Auth.getRole();

    // 1. Medical Records View Access Guard
    const recordsDenied = document.getElementById("records-access-denied");
    const recordsPortal = document.getElementById("records-doctor-portal");
    const deniedRoleSpan = document.getElementById("denied-current-role");

    if (recordsDenied && recordsPortal) {
      if (currentRole === "Doctor") {
        recordsDenied.classList.add("hidden");
        recordsPortal.classList.remove("hidden");
        this.renderMedicalRecords();
      } else {
        recordsDenied.classList.remove("hidden");
        recordsPortal.classList.add("hidden");
        if (deniedRoleSpan) deniedRoleSpan.textContent = currentRole;
      }
    }

    // 2. Patient Registration Form (Receptionist only)
    const patientFormWarning = document.getElementById("patient-form-role-warning");
    const patientSubmitBtn = document.getElementById("btn-submit-patient");
    if (patientFormWarning && patientSubmitBtn) {
      if (currentRole === "Receptionist") {
        patientFormWarning.classList.add("hidden");
        patientSubmitBtn.disabled = false;
        patientSubmitBtn.classList.remove("opacity-50", "cursor-not-allowed");
      } else {
        patientFormWarning.classList.remove("hidden");
        patientSubmitBtn.disabled = true;
        patientSubmitBtn.classList.add("opacity-50", "cursor-not-allowed");
      }
    }

    // 3. Doctor Management Form (Administrator only)
    const doctorFormWarning = document.getElementById("doctor-form-role-warning");
    const doctorSubmitBtn = document.getElementById("btn-submit-doctor");
    const docWarningRole = document.getElementById("doc-warning-role");
    if (doctorFormWarning && doctorSubmitBtn) {
      if (currentRole === "Administrator") {
        doctorFormWarning.classList.add("hidden");
        doctorSubmitBtn.disabled = false;
        doctorSubmitBtn.classList.remove("opacity-50", "cursor-not-allowed");
      } else {
        doctorFormWarning.classList.remove("hidden");
        if (docWarningRole) docWarningRole.textContent = currentRole;
        doctorSubmitBtn.disabled = true;
        doctorSubmitBtn.classList.add("opacity-50", "cursor-not-allowed");
      }
    }

    // 4. Booking Form (Warning notice if not Receptionist)
    const bookingWarning = document.getElementById("booking-role-warning");
    if (bookingWarning) {
      if (currentRole === "Receptionist") {
        bookingWarning.classList.add("hidden");
      } else {
        bookingWarning.classList.remove("hidden");
      }
    }
  },

  async fetchAndRenderAll() {
    if (typeof Api !== 'undefined') {
      try {
        const [patientsData, doctorsData, apptsData] = await Promise.all([
          Api.getPatients(),
          Api.getDoctors(),
          Api.getAppointments()
        ]);
        this.patients = patientsData || [];
        this.doctors = doctorsData || [];
        this.appointments = apptsData || [];

        const recordsRes = await Api.getMedicalRecords();
        if (recordsRes && recordsRes.ok && recordsRes.data && recordsRes.data.data) {
          this.medical_records = recordsRes.data.data;
        } else {
          this.medical_records = DemoData.medical_records || [];
        }
      } catch (err) {
        console.warn("API fetch error, falling back to local data:", err);
        this.patients = [...DemoData.patients];
        this.doctors = [...DemoData.doctors];
        this.appointments = [...DemoData.appointments];
        this.medical_records = [...DemoData.medical_records];
      }
    } else {
      this.patients = [...DemoData.patients];
      this.doctors = [...DemoData.doctors];
      this.appointments = [...DemoData.appointments];
      this.medical_records = [...DemoData.medical_records];
    }

    this.renderAll();
  },

  renderAll() {
    this.renderStats();
    this.renderDashboardSchedule();
    this.renderPatients();
    this.renderDoctors();
    this.renderAppointments();
    this.renderMedicalRecords();
    this.populateDropdowns();
  },

  renderStats() {
    const totalPatientsEl = document.getElementById("stat-total-patients");
    const activeDoctorsEl = document.getElementById("stat-active-doctors");
    const todayApptsEl = document.getElementById("stat-today-appointments");
    const totalRecordsEl = document.getElementById("stat-total-records");

    if (totalPatientsEl) totalPatientsEl.textContent = this.patients.length;

    if (activeDoctorsEl) {
      const activeDocs = this.doctors.filter(d => d.availability_status === "AVAILABLE").length;
      activeDoctorsEl.textContent = activeDocs;
    }

    if (todayApptsEl) {
      const today = new Date().toISOString().split("T")[0];
      const todayCount = this.appointments.filter(a => a.appointment_date === today || a.appointment_date === "2026-11-28").length;
      todayApptsEl.textContent = todayCount;
    }

    if (totalRecordsEl) totalRecordsEl.textContent = this.medical_records.length;
  },

  renderDashboardSchedule() {
    const tbody = document.getElementById("dashboard-schedule-tbody");
    if (!tbody) return;

    if (this.appointments.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" class="px-6 py-4 text-center text-slate-400">No appointments scheduled today.</td></tr>`;
      return;
    }

    tbody.innerHTML = this.appointments.map(appt => {
      let statusClass = "status-pending";
      if (appt.status === "CONFIRMED") statusClass = "status-confirmed";
      if (appt.status === "CANCELLED") statusClass = "status-cancelled";

      return `
        <tr class="hover:bg-slate-50/70 transition">
          <td class="px-6 py-3.5 font-semibold text-slate-900">${appt.time_slot}</td>
          <td class="px-6 py-3.5 font-medium">${appt.patient_name}</td>
          <td class="px-6 py-3.5">${appt.doctor_name}</td>
          <td class="px-6 py-3.5 text-slate-500">${appt.specialty || 'General'}</td>
          <td class="px-6 py-3.5">
            <span class="status-badge ${statusClass}">${appt.status}</span>
          </td>
          <td class="px-6 py-3.5 text-right">
            <button onclick="App.navigateTo('appointments')" class="text-xs text-brand-600 hover:text-brand-800 font-semibold">
              Manage
            </button>
          </td>
        </tr>
      `;
    }).join("");
  },

  renderPatients() {
    const tbody = document.getElementById("patients-tbody");
    const countBadge = document.getElementById("patient-count-badge");
    if (!tbody) return;

    if (countBadge) countBadge.textContent = this.patients.length;

    tbody.innerHTML = this.patients.map(p => `
      <tr class="hover:bg-slate-50 transition">
        <td class="px-4 py-3 font-mono font-bold text-slate-900">${p.patient_id}</td>
        <td class="px-4 py-3 font-semibold text-slate-900">${p.full_name}</td>
        <td class="px-4 py-3 text-slate-600">${p.date_of_birth}</td>
        <td class="px-4 py-3 text-slate-600 font-mono">${p.phone_demo}</td>
        <td class="px-4 py-3 text-slate-500 max-w-xs truncate">${p.emergency_notes || "None"}</td>
        <td class="px-4 py-3 text-right">
          <button onclick="App.quickBookPatient('${p.patient_id}')" class="px-2.5 py-1 text-[11px] font-bold text-brand-600 bg-brand-50 hover:bg-brand-100 rounded border border-brand-200">
            Book Appt
          </button>
        </td>
      </tr>
    `).join("");
  },

  filterPatients() {
    const query = document.getElementById("patient-search-input").value.toLowerCase().trim();
    const rows = document.querySelectorAll("#patients-tbody tr");
    rows.forEach(row => {
      const text = row.textContent.toLowerCase();
      row.style.display = text.includes(query) ? "" : "none";
    });
  },

  renderDoctors() {
    const tbody = document.getElementById("doctors-tbody");
    const countBadge = document.getElementById("doc-count-badge");
    if (!tbody) return;

    if (countBadge) countBadge.textContent = this.doctors.length;

    tbody.innerHTML = this.doctors.map(d => {
      const isAvailable = d.availability_status === "AVAILABLE";
      const statusPill = isAvailable
        ? `<span class="status-badge status-available">AVAILABLE</span>`
        : `<span class="status-badge status-on-leave">ON_LEAVE</span>`;

      return `
        <tr class="hover:bg-slate-50 transition">
          <td class="px-4 py-3 font-mono font-bold text-slate-900">${d.doctor_id}</td>
          <td class="px-4 py-3 font-semibold text-slate-900">${d.doctor_name}</td>
          <td class="px-4 py-3 text-slate-600">
            <span class="bg-slate-100 px-2 py-0.5 rounded text-[11px]">${d.specialty}</span>
          </td>
          <td class="px-4 py-3">${statusPill}</td>
          <td class="px-4 py-3 text-right">
            <button onclick="App.toggleDoctorAvailability('${d.doctor_id}')" class="px-2.5 py-1 text-[11px] font-semibold text-purple-700 bg-purple-50 hover:bg-purple-100 rounded border border-purple-200">
              Toggle Status
            </button>
          </td>
        </tr>
      `;
    }).join("");
  },

  renderAppointments() {
    const tbody = document.getElementById("appointments-tbody");
    const filterEl = document.getElementById("appt-filter-status");
    if (!tbody) return;

    const filterStatus = filterEl ? filterEl.value : "ALL";
    const filtered = this.appointments.filter(a => {
      if (filterStatus === "ALL") return true;
      return a.status === filterStatus;
    });

    if (filtered.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" class="px-4 py-4 text-center text-slate-400">No appointments found.</td></tr>`;
      return;
    }

    tbody.innerHTML = filtered.map(a => {
      let statusClass = "status-pending";
      if (a.status === "CONFIRMED") statusClass = "status-confirmed";
      if (a.status === "CANCELLED") statusClass = "status-cancelled";

      return `
        <tr class="hover:bg-slate-50 transition">
          <td class="px-4 py-3 font-mono font-bold text-slate-900">${a.appointment_id}</td>
          <td class="px-4 py-3 font-medium text-slate-900">${a.patient_name}</td>
          <td class="px-4 py-3">${a.doctor_name}</td>
          <td class="px-4 py-3 text-slate-600">
            <div>${a.appointment_date}</div>
            <div class="text-[10px] text-slate-400">${a.time_slot}</div>
          </td>
          <td class="px-4 py-3">
            <span class="status-badge ${statusClass}">${a.status}</span>
          </td>
          <td class="px-4 py-3 text-right space-x-1">
            ${a.status !== "CONFIRMED" ? `
              <button onclick="App.updateApptStatus('${a.appointment_id}', 'CONFIRMED')" class="px-2 py-0.5 text-[10px] font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded border border-emerald-200">
                Confirm
              </button>
            ` : ""}
            ${a.status !== "CANCELLED" ? `
              <button onclick="App.updateApptStatus('${a.appointment_id}', 'CANCELLED')" class="px-2 py-0.5 text-[10px] font-bold text-red-700 bg-red-50 hover:bg-red-100 rounded border border-red-200">
                Cancel
              </button>
            ` : ""}
          </td>
        </tr>
      `;
    }).join("");
  },

  renderMedicalRecords() {
    const tbody = document.getElementById("records-tbody");
    const countBadge = document.getElementById("records-count-badge");
    const filterPatientEl = document.getElementById("records-filter-patient");
    if (!tbody) return;

    const selectedPatient = filterPatientEl ? filterPatientEl.value : "ALL";
    const filtered = this.medical_records.filter(r => {
      if (selectedPatient === "ALL") return true;
      return r.patient_id === selectedPatient;
    });

    if (countBadge) countBadge.textContent = filtered.length;

    if (filtered.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" class="px-4 py-4 text-center text-slate-400">No medical records found for this patient.</td></tr>`;
      return;
    }

    tbody.innerHTML = filtered.map(r => `
      <tr class="hover:bg-slate-50 transition">
        <td class="px-4 py-3 font-mono font-bold text-slate-900">${r.record_id}</td>
        <td class="px-4 py-3 font-medium text-slate-900">${r.patient_name} (${r.patient_id})</td>
        <td class="px-4 py-3 font-semibold text-slate-800">${r.record_title}</td>
        <td class="px-4 py-3 font-mono text-[11px] text-slate-500">
          <span class="bg-slate-100 px-2 py-1 rounded select-all">${r.file_key}</span>
        </td>
        <td class="px-4 py-3 text-slate-500">${r.created_at}</td>
        <td class="px-4 py-3 text-right">
          <button onclick="App.viewPresignedUrl('${r.record_id}')" class="px-3 py-1 text-xs font-bold text-brand-700 bg-brand-50 hover:bg-brand-100 rounded-lg border border-brand-200 shadow-2xs">
            Inspect S3 URL
          </button>
        </td>
      </tr>
    `).join("");
  },

  populateDropdowns() {
    // 1. Appointment Form: Patients Dropdown
    const apptPatientSelect = document.getElementById("appt-patient");
    if (apptPatientSelect) {
      apptPatientSelect.innerHTML = this.patients.map(p =>
        `<option value="${p.patient_id}">${p.full_name} (${p.patient_id})</option>`
      ).join("");
    }

    // 2. Appointment Form: Doctors Dropdown
    const apptDoctorSelect = document.getElementById("appt-doctor");
    if (apptDoctorSelect) {
      apptDoctorSelect.innerHTML = this.doctors.map(d => {
        const disabled = d.availability_status !== "AVAILABLE" ? "disabled" : "";
        const label = d.availability_status !== "AVAILABLE"
          ? `${d.doctor_name} (${d.specialty}) - ON LEAVE`
          : `${d.doctor_name} (${d.specialty})`;
        return `<option value="${d.doctor_id}" ${disabled}>${label}</option>`;
      }).join("");
    }

    // 3. Medical Records Filter: Patients Dropdown
    const recordsFilterPatient = document.getElementById("records-filter-patient");
    if (recordsFilterPatient) {
      let options = `<option value="ALL">All Patients (Demo)</option>`;
      options += this.patients.map(p =>
        `<option value="${p.patient_id}">${p.full_name} (${p.patient_id})</option>`
      ).join("");
      recordsFilterPatient.innerHTML = options;
    }
  },

  // Form Submissions & Conflict Logic
  async handlePatientSubmit(e) {
    e.preventDefault();

    if (Auth.getRole() !== "Receptionist") {
      this.showToast("Permission Denied: Only Receptionists can register new patients.", "error");
      return;
    }

    const name = document.getElementById("patient-name").value.trim();
    const dob = document.getElementById("patient-dob").value;
    const phone = document.getElementById("patient-phone").value.trim();
    const notes = document.getElementById("patient-notes").value.trim();

    if (!name || !dob || !phone) {
      this.showToast("Please fill in all required patient fields.", "error");
      return;
    }

    const res = await Api.createPatient({
      full_name: name,
      date_of_birth: dob,
      phone_demo: phone,
      emergency_notes: notes
    });

    if (!res.ok) {
      const errMsg = (res.data && res.data.error) || "Failed to register patient.";
      this.showToast(`Error: ${errMsg}`, "error");
      return;
    }

    const created = (res.data && res.data.data) ? res.data.data : { patient_id: 'P10X', full_name: name };
    await this.fetchAndRenderAll();

    document.getElementById("form-add-patient").reset();
    this.showToast(`Patient ${created.full_name} registered successfully (${created.patient_id})!`, "success");
  },

  async handleDoctorSubmit(e) {
    e.preventDefault();

    if (Auth.getRole() !== "Administrator") {
      this.showToast("Permission Denied: Only Administrators can add doctors.", "error");
      return;
    }

    const name = document.getElementById("doc-name").value.trim();
    const specialty = document.getElementById("doc-specialty").value;
    const status = document.getElementById("doc-status").value;

    if (!name) {
      this.showToast("Please provide doctor name.", "error");
      return;
    }

    const res = await Api.createDoctor({
      doctor_name: name,
      specialty: specialty,
      availability_status: status
    });

    if (!res.ok) {
      const errMsg = (res.data && res.data.error) || "Failed to add doctor.";
      this.showToast(`Error: ${errMsg}`, "error");
      return;
    }

    const created = (res.data && res.data.data) ? res.data.data : { doctor_id: 'D20X', doctor_name: name };
    await this.fetchAndRenderAll();

    document.getElementById("form-add-doctor").reset();
    this.showToast(`Dr. ${created.doctor_name} added to roster (${created.doctor_id})!`, "success");
  },

  async toggleDoctorAvailability(doctorId) {
    if (Auth.getRole() !== "Administrator") {
      this.showToast("Admin access required to toggle doctor availability.", "error");
      return;
    }

    const doctor = this.doctors.find(d => d.doctor_id === doctorId);
    if (!doctor) return;

    const newStatus = (doctor.availability_status === "AVAILABLE") ? "ON_LEAVE" : "AVAILABLE";
    const res = await Api.toggleDoctorStatus(doctorId, newStatus);

    if (!res.ok) {
      this.showToast(`Failed to update status: ${(res.data && res.data.error) || 'Backend error'}`, "error");
      return;
    }

    await this.fetchAndRenderAll();
    this.showToast(`Updated ${doctor.doctor_name} status to ${newStatus}`, "info");
  },

  checkBookingConflict() {
    const doctorId = document.getElementById("appt-doctor").value;
    const date = document.getElementById("appt-date").value;
    const slot = document.getElementById("appt-slot").value;
    const indicator = document.getElementById("slot-conflict-indicator");
    const submitBtn = document.getElementById("btn-submit-appointment");

    if (!doctorId || !date || !slot || !indicator) return false;

    // Check existing appointments for conflict (same doctor + same date + same slot + not cancelled)
    const conflict = this.appointments.find(a =>
      a.doctor_id === doctorId &&
      a.appointment_date === date &&
      a.time_slot === slot &&
      a.status !== "CANCELLED"
    );

    if (conflict) {
      indicator.className = "p-3 rounded-lg text-xs border border-red-300 bg-red-50 text-red-900 flex items-start space-x-2";
      indicator.innerHTML = `
        <span class="text-base">⚠️</span>
        <div>
          <strong class="font-bold">Duplicate Slot Conflict!</strong><br>
          ${conflict.doctor_name || 'Selected Doctor'} is already booked on ${date} at ${slot} (${conflict.patient_name || 'Patient'}). Choose another slot or date.
        </div>
      `;
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.classList.add("opacity-50", "cursor-not-allowed");
      }
      return true;
    } else {
      indicator.className = "p-3 rounded-lg text-xs border border-emerald-200 bg-emerald-50 text-emerald-800 flex items-start space-x-2";
      indicator.innerHTML = `
        <span class="text-base">✅</span>
        <div>
          <strong class="font-semibold">Slot Available:</strong> No conflicting booking for selected doctor at this date and time.
        </div>
      `;
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.classList.remove("opacity-50", "cursor-not-allowed");
      }
      return false;
    }
  },

  async handleAppointmentSubmit(e) {
    e.preventDefault();

    const patientId = document.getElementById("appt-patient").value;
    const doctorId = document.getElementById("appt-doctor").value;
    const date = document.getElementById("appt-date").value;
    const slot = document.getElementById("appt-slot").value;

    const res = await Api.createAppointment({
      patient_id: patientId,
      doctor_id: doctorId,
      appointment_date: date,
      time_slot: slot
    });

    if (!res.ok) {
      if (res.status === 409) {
        // Backend detected duplicate slot!
        const msg = (res.data && res.data.message) || "Doctor is already booked on this slot!";
        this.showToast(`[409 Conflict]: ${msg}`, "error");
        this.checkBookingConflict();
      } else {
        const errMsg = (res.data && res.data.error) || "Failed to book appointment.";
        this.showToast(`Error: ${errMsg}`, "error");
      }
      return;
    }

    const created = (res.data && res.data.data) ? res.data.data : { appointment_id: 'APT-NEW' };
    await this.fetchAndRenderAll();

    // Trigger Notification simulation
    this.showToast(`Booking ${created.appointment_id} confirmed by backend!`, "success");

    if (res.data && res.data.eventWorkflow) {
      setTimeout(() => {
        this.showToast(`[AWS SNS Alert]: Event dispatched to Amazon SNS topic: ${res.data.eventWorkflow.topicArn}`, "info");
      }, 700);
    }

    // Re-check conflict to update indicator
    this.checkBookingConflict();
  },

  async updateApptStatus(apptId, newStatus) {
    const res = await Api.updateAppointmentStatus(apptId, newStatus);
    if (!res.ok) {
      this.showToast(`Failed to update status: ${(res.data && res.data.error) || 'Backend error'}`, "error");
      return;
    }
    await this.fetchAndRenderAll();
    this.showToast(`Appointment ${apptId} status changed to ${newStatus}`, "info");
  },

  quickBookPatient(patientId) {
    this.navigateTo("appointments");
    const select = document.getElementById("appt-patient");
    if (select) {
      select.value = patientId;
      this.checkBookingConflict();
    }
  },

  async viewPresignedUrl(recordId) {
    const modal = document.getElementById("modal-presigned-url");
    const keyEl = document.getElementById("modal-s3-key");
    const linkEl = document.getElementById("modal-presigned-link");

    const res = await Api.getPresignedUrl(recordId);

    if (!res.ok) {
      this.showToast(`Access Denied: ${(res.data && res.data.error) || 'Only Doctors can inspect presigned URLs.'}`, "error");
      return;
    }

    const data = res.data;
    if (keyEl) keyEl.textContent = data.file_key;
    if (linkEl) linkEl.textContent = data.presigned_download_url;
    if (modal) modal.classList.remove("hidden");
  },

  closePresignedModal() {
    const modal = document.getElementById("modal-presigned-url");
    if (modal) modal.classList.add("hidden");
  },

  showToast(message, type = "info") {
    const container = document.getElementById("toast-container");
    if (!container) return;

    const toast = document.createElement("div");
    let bg = "bg-slate-900 text-white";
    let icon = "ℹ️";

    if (type === "success") {
      bg = "bg-emerald-600 text-white";
      icon = "✅";
    } else if (type === "error") {
      bg = "bg-red-600 text-white";
      icon = "❌";
    } else if (type === "info") {
      bg = "bg-brand-700 text-white";
      icon = "🔔";
    }

    toast.className = `${bg} px-4 py-3 rounded-xl shadow-lg text-xs font-medium flex items-center space-x-2 toast-entry pointer-events-auto max-w-sm`;
    toast.innerHTML = `<span>${icon}</span><span class="flex-1">${message}</span>`;

    container.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = "0";
      toast.style.transition = "opacity 0.3s ease";
      setTimeout(() => toast.remove(), 300);
    }, 4500);
  }
};

// Hook into Auth role switching so UI and data re-evaluate dynamically
if (typeof Auth !== 'undefined') {
  const originalSetRole = Auth.setRole.bind(Auth);
  Auth.setRole = function (roleName, showToast = true) {
    originalSetRole(roleName, showToast);
    if (App && typeof App.fetchAndRenderAll === 'function') {
      App.fetchAndRenderAll();
    }
  };
}

// Initialize app when DOM is ready
document.addEventListener("DOMContentLoaded", () => {
  App.init();
});
