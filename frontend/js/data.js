/**
 * Cloud Hospital Management System (CloudHMS)
 * Mock Seed Data (Strictly Fictional Academic Data)
 */

const DemoData = {
  // Initial Registered Patients
  patients: [
    {
      patient_id: "P101",
      full_name: "Jane Doe (Demo)",
      date_of_birth: "1994-06-15",
      phone_demo: "+1 555-0145",
      emergency_notes: "Mild penicillin allergy. Blood group O+",
      created_at: "2026-11-20 09:15:00"
    },
    {
      patient_id: "P102",
      full_name: "Alex Vance (Demo)",
      date_of_birth: "1988-03-22",
      phone_demo: "+1 555-0198",
      emergency_notes: "Seasonal asthmatic bronchitis.",
      created_at: "2026-11-21 11:30:00"
    },
    {
      patient_id: "P103",
      full_name: "Robert Mac (Demo)",
      date_of_birth: "1975-11-04",
      phone_demo: "+1 555-0172",
      emergency_notes: "Hypertension under observation.",
      created_at: "2026-11-23 14:10:00"
    },
    {
      patient_id: "P104",
      full_name: "Emily Watson (Demo)",
      date_of_birth: "2001-09-18",
      phone_demo: "+1 555-0121",
      emergency_notes: "Routine health checkup.",
      created_at: "2026-11-25 16:45:00"
    }
  ],

  // Hospital Doctors Roster
  doctors: [
    {
      doctor_id: "D201",
      doctor_name: "Dr. Sarah Connor, MD",
      specialty: "Cardiology",
      availability_status: "AVAILABLE",
      created_at: "2026-10-01 08:00:00"
    },
    {
      doctor_id: "D202",
      doctor_name: "Dr. Bruce Banner, MD",
      specialty: "Pediatrics",
      availability_status: "AVAILABLE",
      created_at: "2026-10-01 08:00:00"
    },
    {
      doctor_id: "D203",
      doctor_name: "Dr. Clara Oswald, MD",
      specialty: "General Medicine",
      availability_status: "AVAILABLE",
      created_at: "2026-10-01 08:00:00"
    },
    {
      doctor_id: "D204",
      doctor_name: "Dr. Gregory House, MD",
      specialty: "Neurology",
      availability_status: "ON_LEAVE",
      created_at: "2026-10-05 09:00:00"
    }
  ],

  // Scheduled Appointments
  appointments: [
    {
      appointment_id: "APT-1001",
      patient_id: "P101",
      patient_name: "Jane Doe (Demo)",
      doctor_id: "D201",
      doctor_name: "Dr. Sarah Connor, MD",
      specialty: "Cardiology",
      appointment_date: "2026-11-28",
      time_slot: "09:30 - 10:00 AM",
      status: "CONFIRMED",
      created_at: "2026-11-26 10:00:00"
    },
    {
      appointment_id: "APT-1002",
      patient_id: "P102",
      patient_name: "Alex Vance (Demo)",
      doctor_id: "D202",
      doctor_name: "Dr. Bruce Banner, MD",
      specialty: "Pediatrics",
      appointment_date: "2026-11-28",
      time_slot: "10:30 - 11:00 AM",
      status: "PENDING",
      created_at: "2026-11-27 14:20:00"
    },
    {
      appointment_id: "APT-1003",
      patient_id: "P103",
      patient_name: "Robert Mac (Demo)",
      doctor_id: "D203",
      doctor_name: "Dr. Clara Oswald, MD",
      specialty: "General Medicine",
      appointment_date: "2026-11-29",
      time_slot: "02:00 - 02:30 PM",
      status: "CONFIRMED",
      created_at: "2026-11-27 16:00:00"
    }
  ],

  // Medical Record References (Zero Public Data - Private S3 References)
  medical_records: [
    {
      record_id: "REC-701",
      patient_id: "P101",
      patient_name: "Jane Doe (Demo)",
      doctor_id: "D201",
      doctor_name: "Dr. Sarah Connor, MD",
      record_title: "Resting Electrocardiogram (ECG) Report",
      file_key: "records/p101/2026-11-ecg_resting_scan.pdf",
      created_at: "2026-11-22"
    },
    {
      record_id: "REC-702",
      patient_id: "P101",
      patient_name: "Jane Doe (Demo)",
      doctor_id: "D201",
      doctor_name: "Dr. Sarah Connor, MD",
      record_title: "Lipid Profile & Serum Electrolytes Test",
      file_key: "records/p101/2026-11-lipid_panel_lab.pdf",
      created_at: "2026-11-24"
    },
    {
      record_id: "REC-703",
      patient_id: "P102",
      patient_name: "Alex Vance (Demo)",
      doctor_id: "D202",
      doctor_name: "Dr. Bruce Banner, MD",
      record_title: "Chest Radiography (X-Ray Digital Scan)",
      file_key: "records/p102/2026-10-chest_xray_posteroanterior.pdf",
      created_at: "2026-10-18"
    },
    {
      record_id: "REC-704",
      patient_id: "P103",
      patient_name: "Robert Mac (Demo)",
      doctor_id: "D203",
      doctor_name: "Dr. Clara Oswald, MD",
      record_title: "24-Hour Ambulatory Blood Pressure Report",
      file_key: "records/p103/2026-11-ambulatory_bp_trace.pdf",
      created_at: "2026-11-15"
    }
  ]
};
