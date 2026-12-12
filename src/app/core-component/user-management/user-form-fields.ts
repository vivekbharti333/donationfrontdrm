export const personalFields = [
  { key: 'firstName', label: 'First name', type: 'text', autocomplete: 'given-name' },
  { key: 'lastName', label: 'Last name', type: 'text', autocomplete: 'family-name' },
  { key: 'dob', label: 'Date of birth', type: 'date', autocomplete: 'bday' },
  { key: 'mobileNo', label: 'Mobile number', type: 'tel', autocomplete: 'tel-national' },
  { key: 'alternateMobile', label: 'Alternate mobile number', type: 'tel', autocomplete: 'off' },
  { key: 'emailId', label: 'Email address', type: 'email', autocomplete: 'email' },
];
export const addressFields = [
  { key: 'addressLine', label: 'Street address', limit: 100 },
  { key: 'landmark', label: 'Landmark', limit: 30 },
  { key: 'city', label: 'City', limit: 50 },
  { key: 'district', label: 'District', limit: 50 },
  { key: 'state', label: 'State', limit: 50 },
  { key: 'pincode', label: 'PIN code', limit: 50 },
  { key: 'country', label: 'Country', limit: 50 },
];
