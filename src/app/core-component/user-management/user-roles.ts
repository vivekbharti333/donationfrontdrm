import { Constant } from 'src/app/core/constant/constants';

const admin = { value: Constant.admin, name: 'Admin' };
const leader = { value: Constant.teamLeader, name: 'Team Leader' };
const officer = { value: Constant.fundraisingOfficer, name: 'Fundraising Officer' };
const executive = { value: Constant.donorExecutive, name: 'Donor Executive' };

export function userRolesForService(service: unknown, loginRole: string) {
  switch (String(service ?? '').trim().toUpperCase()) {
    case 'SCHOOL':
      return [
        { value: Constant.admin, name: 'ADMIN' },
        { value: 'ACCOUNTANT', name: 'ACCOUNTANT' },
        { value: 'TEACHER', name: 'TEACHER' },
      ];
    case 'DONATION':
      return [admin, leader, officer, executive];
  }

  switch (loginRole) {
    case Constant.mainAdmin:
      return [{ value: Constant.superAdmin, name: 'Superadmin' }, admin, leader, officer];
    case Constant.superAdmin:
      return [admin, leader, officer, { ...executive, name: 'Donation Executive' }];
    case Constant.admin:
      return [leader, officer];
    case Constant.teamLeader:
      return [officer];
    default:
      return [];
  }
}
