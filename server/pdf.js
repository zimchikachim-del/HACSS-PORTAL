'use strict';

const PDFDocument = require('pdfkit');

const NAVY = '#0b2545';
const GOLD = '#c9a227';

function buildPdf(draw) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 50, info: { Author: 'Holy Angels Comprehensive Secondary School' } });
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    draw(doc);
    doc.end();
  });
}

function header(doc, title, subtitle) {
  doc.rect(0, 0, doc.page.width, 96).fill(NAVY);
  doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(17).text('HOLY ANGELS COMPREHENSIVE SECONDARY SCHOOL', 50, 28, { width: doc.page.width - 100, align: 'center' });
  doc.font('Helvetica').fontSize(10.5).fillColor('#d9e2ef').text(subtitle, 50, 54, { width: doc.page.width - 100, align: 'center' });
  doc.fillColor(NAVY).font('Helvetica-Bold').fontSize(15).text(title, 50, 118, { width: doc.page.width - 100, align: 'center' });
  doc.moveTo(50, 142).lineTo(doc.page.width - 50, 142).strokeColor(GOLD).lineWidth(1.5).stroke();
}

function field(doc, label, value, x, y, width) {
  doc.font('Helvetica').fontSize(8.5).fillColor('#5b6b82').text(label.toUpperCase(), x, y, { width });
  doc.font('Helvetica').fontSize(11).fillColor(NAVY).text(value || '—', x, y + 12, { width });
}

function footer(doc, text) {
  const y = doc.page.height - 60;
  doc.moveTo(50, y - 12).lineTo(doc.page.width - 50, y - 12).strokeColor('#c8d2e0').lineWidth(0.8).stroke();
  doc.font('Helvetica-Oblique').fontSize(8.5).fillColor('#5b6b82').text(text, 50, y, { width: doc.page.width - 100, align: 'center' });
}

async function acknowledgementPdf(app) {
  return buildPdf((doc) => {
    header(doc, 'ADMISSION APPLICATION ACKNOWLEDGEMENT', 'Online Admission Portal');
    let y = 165;
    doc.font('Helvetica-Bold').fontSize(12).fillColor(NAVY).text(`Application Reference: ${app.ref}`, 50, y);
    y += 22;
    field(doc, 'Date of application', app.date_of_application, 50, y, 240);
    field(doc, 'Application status', 'Submitted', 310, y, 240);
    y += 52;
    doc.font('Helvetica-Bold').fontSize(11).fillColor(NAVY).text('Student Information', 50, y);
    y += 18;
    field(doc, 'Full name', app.full_name, 50, y, 240);
    field(doc, 'Date of birth', app.dob, 310, y, 240);
    y += 46;
    field(doc, 'Gender', app.gender, 50, y, 240);
    field(doc, 'Class applying for', app.class_applying, 310, y, 240);
    y += 46;
    field(doc, 'Home address', app.home_address, 50, y, 500);
    y += 56;
    field(doc, 'Previous school', app.previous_school || 'Not provided', 50, y, 500);
    y += 102;
    doc.font('Helvetica-Bold').fontSize(11).fillColor(NAVY).text('Parent / Guardian', 50, y);
    y += 18;
    field(doc, 'Full name', app.parent_name, 50, y, 240);
    field(doc, 'Relationship', app.relationship, 310, y, 240);
    y += 46;
    field(doc, 'Phone number', app.parent_phone, 50, y, 240);
    field(doc, 'Email address', app.parent_email, 310, y, 240);
    y += 46;
    field(doc, 'Residential address', app.parent_address, 50, y, 500);
    y += 74;
    doc.font('Helvetica-Bold').fontSize(11).fillColor(NAVY).text('Next steps', 50, y);
    y += 18;
    doc.font('Helvetica').fontSize(10).fillColor('#1f2d3d').text(
      `Track this application at any time using the reference number ${app.ref}, the student's date of birth and the parent email address provided. ` +
        'Only applications approved by the Admissions Office create an admission number and portal accounts. Keep this acknowledgement for your records.',
      50,
      y,
      { width: 500, lineGap: 3 }
    );
    y += 76;
    doc.font('Helvetica-Bold').fontSize(10).fillColor(NAVY).text('Parent / Guardian declaration', 50, y);
    y += 16;
    doc.font('Helvetica').fontSize(9.5).fillColor('#1f2d3d').text(
      `I, ${app.consent_name}, confirm that the information provided is true and complete, and I consent to its processing for admission purposes.`,
      50,
      y,
      { width: 500 }
    );
    footer(doc, 'This acknowledgement is issued electronically. Admission is not guaranteed until written approval by the Admissions Office.');
  });
}

async function confirmationPdf({ student, registration }) {
  return buildPdf((doc) => {
    header(doc, 'ONLINE SCHOOL REGISTRATION CONFIRMATION', 'Parent / Guardian portal');
    let y = 165;
    doc.font('Helvetica-Bold').fontSize(12).fillColor(NAVY).text(`Admission Number: ${student.admission_number}`, 50, y);
    y += 22;
    field(doc, 'Student name', student.full_name, 50, y, 240);
    field(doc, 'Approved class', student.class_name, 310, y, 240);
    y += 46;
    field(doc, 'Date of birth', student.dob, 50, y, 240);
    field(doc, 'Registration submitted', registration.submitted_at ? registration.submitted_at.slice(0, 10) : '—', 310, y, 240);
    y += 46;
    field(doc, 'Student phone', registration.student_phone, 50, y, 240);
    field(doc, 'Nationality', registration.nationality, 310, y, 240);
    y += 46;
    field(doc, 'State of origin', registration.state_of_origin, 50, y, 240);
    field(doc, 'Religion', registration.religion, 310, y, 240);
    y += 46;
    field(doc, 'Emergency contact', `${registration.emergency_name} (${registration.emergency_relationship})`, 50, y, 240);
    field(doc, 'Emergency phone', registration.emergency_phone, 310, y, 240);
    y += 46;
    field(doc, 'Previous school', registration.prev_school_name, 50, y, 500);
    y += 46;
    field(doc, 'Previous school address', registration.prev_school_address, 50, y, 500);
    y += 46;
    field(doc, 'Last class completed', registration.prev_class_completed, 50, y, 240);
    field(doc, 'Declaration signed by', registration.declaration_name, 310, y, 240);
    y += 64;
    doc.font('Helvetica-Bold').fontSize(11).fillColor(NAVY).text('Class confirmation', 50, y);
    y += 18;
    doc.font('Helvetica').fontSize(10).fillColor('#1f2d3d').text(
      `The student has been confirmed for placement in ${student.class_name}. Registration details submitted online are complete and recorded by the school.`,
      50,
      y,
      { width: 500 }
    );
    footer(doc, 'Please retain this confirmation. Report to the school office with original documents for verification.');
  });
}

module.exports = { acknowledgementPdf, confirmationPdf };
