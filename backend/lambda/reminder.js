/**
 * Cloud Hospital Management System (CloudHMS)
 * EventBridge Scheduled Appointment Reminder Worker
 * Triggered automatically by Amazon EventBridge cron schedule
 */

const { getDbPool } = require('./db_rds');
let SNSClient = null;
let PublishCommand = null;

try {
  const sns = require('@aws-sdk/client-sns');
  SNSClient = sns.SNSClient;
  PublishCommand = sns.PublishCommand;
} catch {
  // Pre-installed in AWS Lambda Node.js 20.x runtime; lazy loaded if local
}

exports.handler = async (event, context) => {
  console.log('================================================================');
  console.log(' Amazon EventBridge Reminder Worker Triggered');
  console.log(` Time: ${new Date().toISOString()}`);
  console.log(' Event Source:', event['detail-type'] || 'Scheduled Cron Event');
  console.log('================================================================');

  const snsTopicArn = process.env.SNS_TOPIC_ARN;
  const region = process.env.AWS_REGION || 'us-east-1';

  try {
    const pool = await getDbPool();

    // Query for confirmed appointments scheduled for tomorrow (or test date)
    // In demo/test mode, look for confirmed appointments
    const [appointments] = await pool.query(`
      SELECT a.*, p.full_name as patient_name, p.phone_demo, d.doctor_name, d.specialty
      FROM appointments a
      JOIN patients p ON a.patient_id = p.patient_id
      JOIN doctors d ON a.doctor_id = d.doctor_id
      WHERE a.status = 'CONFIRMED'
      ORDER BY a.appointment_date ASC, a.time_slot ASC
      LIMIT 10
    `);

    console.log(`Found ${appointments.length} upcoming confirmed appointment(s) to process.`);

    const notificationsSent = [];

    let snsClient = null;
    if (SNSClient && snsTopicArn) {
      snsClient = new SNSClient({ region });
    }

    for (const appt of appointments) {
      const subject = `Appointment Reminder: ${appt.doctor_name} (${appt.appointment_date})`;
      const message = `Hello ${appt.patient_name}, this is a reminder for your upcoming consultation with ${appt.doctor_name} (${appt.specialty}) scheduled for ${appt.appointment_date} at ${appt.time_slot}. Please arrive 10 minutes early.`;

      let messageId = `simulated-${Date.now()}`;

      if (snsClient && snsTopicArn) {
        try {
          const command = new PublishCommand({
            TopicArn: snsTopicArn,
            Subject: subject,
            Message: message,
            MessageAttributes: {
              AppointmentId: { DataType: 'String', StringValue: appt.appointment_id },
              PatientPhone: { DataType: 'String', StringValue: appt.phone_demo }
            }
          });
          const response = await snsClient.send(command);
          messageId = response.MessageId;
          console.log(`[SNS SUCCESS] Dispatched notification for ${appt.appointment_id} -> MessageId: ${messageId}`);
        } catch (snsErr) {
          console.warn(`[SNS ERROR] Could not publish to SNS: ${snsErr.message}`);
        }
      } else {
        console.log(`[DEMO LOG] Notification dispatched: ${subject} -> ${appt.phone_demo}`);
      }

      notificationsSent.push({
        appointment_id: appt.appointment_id,
        patient_name: appt.patient_name,
        doctor: appt.doctor_name,
        date: appt.appointment_date,
        slot: appt.time_slot,
        messageId
      });
    }

    return {
      statusCode: 200,
      body: JSON.stringify({
        message: `Successfully processed reminders via EventBridge & SNS.`,
        remindersCount: notificationsSent.length,
        dispatched: notificationsSent
      }, null, 2)
    };

  } catch (error) {
    console.error('[ERROR] Reminder Worker failed:', error);
    return {
      statusCode: 500,
      body: JSON.stringify({ error: error.message })
    };
  }
};
