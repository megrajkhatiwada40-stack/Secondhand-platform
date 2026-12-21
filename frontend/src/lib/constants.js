export const SALESPERSON_STATUS = Object.freeze({
  PENDING: 'PENDING',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
  SUSPENDED: 'SUSPENDED',
  DRAFT: 'DRAFT',
});

export const SALESPERSON_STATUS_CONTENT = Object.freeze({
  PENDING: {
    label: 'Under review',
    tone: 'warning',
    title: 'Your application is being reviewed',
    description:
      'Our admin team is checking your store and verification details. You can keep your information up to date while you wait.',
  },
  APPROVED: {
    label: 'Approved',
    tone: 'success',
    title: 'Your store is approved',
    description: 'Your seller account is active. Keep your store and contact details accurate for customers.',
  },
  REJECTED: {
    label: 'Needs changes',
    tone: 'danger',
    title: 'Your application needs some changes',
    description: 'Review the feedback below, update your details, and resubmit your application for review.',
  },
  SUSPENDED: {
    label: 'Suspended',
    tone: 'danger',
    title: 'Your seller account is suspended',
    description: 'Please contact support for help with restoring your store.',
  },
  DRAFT: {
    label: 'Draft',
    tone: 'neutral',
    title: 'Complete your seller profile',
    description: 'Finish your store details and submit your application for review.',
  },
});
