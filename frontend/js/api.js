/**
 * Cloud Hospital Management System (CloudHMS)
 * API Client Layer: Connects Frontend UI to Backend REST APIs
 * Supports both Live Backend Mode and Fallback Demo Mode
 */

const Api = {
  baseUrl: 'http://127.0.0.1:5000/api',
  isConnected: false,

  // Initialize and check backend connectivity
  async init() {
    await this.checkHealth();
    // Periodically probe health every 15 seconds
    setInterval(() => this.checkHealth(), 15000);
  },

  async checkHealth() {
    try {
      const res = await fetch(`${this.baseUrl}/health`, {
        method: 'GET',
        headers: { 'Accept': 'application/json' }
      });
      if (res.ok) {
        this.isConnected = true;
        this.updateStatusBadge(true);
        return true;
      }
    } catch (err) {
      // Backend not running or unreachable
      this.isConnected = false;
      this.updateStatusBadge(false);
      return false;
    }
  },

  updateStatusBadge(connected) {
    const badge = document.getElementById('backend-status-badge');
    if (!badge) return;

    if (connected) {
      badge.className = 'inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300 shadow-2xs';
      badge.innerHTML = `<span class="w-1.5 h-1.5 mr-1.5 rounded-full bg-emerald-500 animate-pulse"></span> API: Live (Port 5000)`;
    } else {
      badge.className = 'inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300';
      badge.innerHTML = `<span class="w-1.5 h-1.5 mr-1.5 rounded-full bg-amber-500"></span> API: Standalone Demo`;
    }
  },

  // Base HTTP request handler with automatic Cognito role / JWT token attachment
  async request(endpoint, options = {}) {
    const role = Auth ? Auth.getRole() : 'Receptionist';
    const user = Auth ? Auth.getUser() : null;
    const cognitoToken = typeof CognitoService !== 'undefined' ? CognitoService.getIdToken() : null;

    const headers = {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      'x-user-role': role,
      'Authorization': cognitoToken ? `Bearer ${cognitoToken}` : `Bearer ${role}`,
      ...(user ? { 'x-user-name': user.name } : {}),
      ...(role === 'Doctor' ? { 'x-doctor-id': 'D201' } : {}),
      ...(options.headers || {})
    };

    const config = {
      ...options,
      headers
    };

    try {
      const response = await fetch(`${this.baseUrl}${endpoint}`, config);
      const data = await response.json().catch(() => ({}));

      return {
        ok: response.ok,
        status: response.status,
        data
      };
    } catch (error) {
      return {
        ok: false,
        status: 0,
        error: error.message || 'Network error connecting to backend REST API.'
      };
    }
  },

  // Patients API
  async getPatients() {
    if (this.isConnected) {
      const res = await this.request('/patients');
      if (res.ok && res.data && res.data.data) {
        return res.data.data;
      }
    }
    return DemoData.patients;
  },

  async createPatient(patientData) {
    if (this.isConnected) {
      const res = await this.request('/patients', {
        method: 'POST',
        body: JSON.stringify(patientData)
      });
      return res;
    } else {
      // Fallback local simulation
      const newId = `P10${DemoData.patients.length + 1}`;
      const newPatient = {
        patient_id: newId,
        ...patientData,
        created_at: new Date().toISOString().replace('T', ' ').substring(0, 19)
      };
      DemoData.patients.unshift(newPatient);
      return { ok: true, status: 201, data: { data: newPatient } };
    }
  },

  // Doctors API
  async getDoctors() {
    if (this.isConnected) {
      const res = await this.request('/doctors');
      if (res.ok && res.data && res.data.data) {
        return res.data.data;
      }
    }
    return DemoData.doctors;
  },

  async createDoctor(doctorData) {
    if (this.isConnected) {
      const res = await this.request('/doctors', {
        method: 'POST',
        body: JSON.stringify(doctorData)
      });
      return res;
    } else {
      const newId = `D20${DemoData.doctors.length + 1}`;
      const newDoctor = {
        doctor_id: newId,
        ...doctorData,
        created_at: new Date().toISOString().replace('T', ' ').substring(0, 19)
      };
      DemoData.doctors.push(newDoctor);
      return { ok: true, status: 201, data: { data: newDoctor } };
    }
  },

  async toggleDoctorStatus(doctorId, newStatus) {
    if (this.isConnected) {
      const res = await this.request(`/doctors/${doctorId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: newStatus })
      });
      return res;
    } else {
      const doc = DemoData.doctors.find(d => d.doctor_id === doctorId);
      if (doc) doc.availability_status = newStatus;
      return { ok: true, status: 200, data: { data: doc } };
    }
  },

  // Appointments API
  async getAppointments() {
    if (this.isConnected) {
      const res = await this.request('/appointments');
      if (res.ok && res.data && res.data.data) {
        return res.data.data;
      }
    }
    return DemoData.appointments;
  },

  async createAppointment(apptData) {
    if (this.isConnected) {
      const res = await this.request('/appointments', {
        method: 'POST',
        body: JSON.stringify(apptData)
      });
      return res;
    } else {
      // Local fallback conflict check
      const conflict = DemoData.appointments.find(a =>
        a.doctor_id === apptData.doctor_id &&
        a.appointment_date === apptData.appointment_date &&
        a.time_slot === apptData.time_slot &&
        a.status !== 'CANCELLED'
      );

      if (conflict) {
        return {
          ok: false,
          status: 409,
          data: {
            error: 'Double-Booking Conflict Detected',
            message: `Doctor is already booked on ${apptData.appointment_date} at ${apptData.time_slot}.`
          }
        };
      }

      const patient = DemoData.patients.find(p => p.patient_id === apptData.patient_id);
      const doctor = DemoData.doctors.find(d => d.doctor_id === apptData.doctor_id);
      const newId = `APT-${1000 + DemoData.appointments.length + 1}`;
      const newAppt = {
        appointment_id: newId,
        patient_id: apptData.patient_id,
        patient_name: patient ? patient.full_name : apptData.patient_id,
        doctor_id: apptData.doctor_id,
        doctor_name: doctor ? doctor.doctor_name : apptData.doctor_id,
        specialty: doctor ? doctor.specialty : 'General',
        appointment_date: apptData.appointment_date,
        time_slot: apptData.time_slot,
        status: 'CONFIRMED',
        created_at: new Date().toISOString().replace('T', ' ').substring(0, 19)
      };
      DemoData.appointments.unshift(newAppt);
      return {
        ok: true,
        status: 201,
        data: {
          data: newAppt,
          eventWorkflow: {
            topicArn: 'arn:aws:sns:us-east-1:123456789012:hospital-appointment-confirmation',
            status: 'PUBLISHED'
          }
        }
      };
    }
  },

  async updateAppointmentStatus(apptId, newStatus) {
    if (this.isConnected) {
      const res = await this.request(`/appointments/${apptId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: newStatus })
      });
      return res;
    } else {
      const appt = DemoData.appointments.find(a => a.appointment_id === apptId);
      if (appt) appt.status = newStatus;
      return { ok: true, status: 200, data: { data: appt } };
    }
  },

  // Medical Records API
  async getMedicalRecords() {
    if (this.isConnected) {
      const res = await this.request('/records');
      return res;
    } else {
      const role = Auth.getRole();
      if (role !== 'Doctor') {
        return {
          ok: false,
          status: 403,
          data: {
            error: 'Forbidden: Medical records are restricted to authenticated Doctors under HIPAA/compliance simulation.'
          }
        };
      }
      return {
        ok: true,
        status: 200,
        data: { data: DemoData.medical_records }
      };
    }
  },

  async getPresignedUrl(recordId) {
    if (this.isConnected) {
      const res = await this.request(`/records/${recordId}/presigned-url`);
      return res;
    } else {
      const record = DemoData.medical_records.find(r => r.record_id === recordId);
      if (!record) return { ok: false, status: 404, error: 'Record not found' };

      const mockSig = Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15);
      const url = `https://cloud-hms-records-demo-us-east-1.s3.amazonaws.com/${record.file_key}?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Credential=DEMO_SIGV4_CREDENTIAL%2F20261201%2Fus-east-1%2Fs3%2Faws4_request&X-Amz-Date=20261201T100000Z&X-Amz-Expires=900&X-Amz-SignedHeaders=host&X-Amz-Signature=${mockSig}`;

      return {
        ok: true,
        status: 200,
        data: {
          file_key: record.file_key,
          presigned_download_url: url,
          expires_in_seconds: 900
        }
      };
    }
  }
};
