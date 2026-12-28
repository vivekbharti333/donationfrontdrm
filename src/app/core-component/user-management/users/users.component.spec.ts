import { FormBuilder } from '@angular/forms';
import { fakeAsync, tick } from '@angular/core/testing';
import { BehaviorSubject, EMPTY, of, Subject, throwError } from 'rxjs';
import { UsersComponent } from './users.component';

describe('UsersComponent list and address editing', () => {
  let component: UsersComponent;
  let api: any;
  let messages: any;
  let pagination: any;
  let dialog: any;
  let closed: Subject<void>;
  beforeEach(() => {
    closed = new Subject<void>();
    dialog = { open: jasmine.createSpy().and.callFake(() => ({
      afterClosed: () => closed.asObservable(), close: () => closed.next()
    })) };
    api = { getAddressDetailsByUserId: jasmine.createSpy(), updateUserDetails: jasmine.createSpy(),
      getUserDetailsList: () => of({ responseCode: 200, listPayload: [] }), getTeamleaderList: () => of({ responseCode: 200, listPayload: [] }) };
    messages = { add: jasmine.createSpy() };
    pagination = { tablePageSize: new BehaviorSubject({ skip: 0, limit: 2, pageSize: 2 }), calculatePageSize: new BehaviorSubject({}) };
    component = new UsersComponent({} as any, pagination, {} as any, {} as any, new FormBuilder(),
      { getLoginUser: () => ({ roleType: 'SUPERADMIN' }) } as any, messages, api, dialog, { get: () => 'SUPERADMIN' } as any);
    component.createForms();
  });
  it('opens immediately, ignores double clicks and cancels a pending lookup on close', () => {
    const pending = new Subject<any>();
    api.getAddressDetailsByUserId.and.returnValues(pending, of({ responseCode: 204 }));
    const user = { id: 1, loginId: 'first', firstName: 'Asha' };
    component.openEditModal({} as any, user);
    component.openEditModal({} as any, user);
    expect(dialog.open).toHaveBeenCalledTimes(1);
    expect(component.loadingAddresses).toBeTrue();
    expect(component.editUserForm.value.loginId).toBe('first');
    component.userUpdateDialog.close();
    expect(pending.observed).toBeFalse();
    component.openEditModal({} as any, { id: 2, loginId: 'second' });
    expect(dialog.open).toHaveBeenCalledTimes(2);
    expect(component.editUserForm.value.loginId).toBe('second');
    expect(component.loadingAddresses).toBeFalse();
    expect(component.addressList.length).toBe(2);
  });
  it('preserves typing when a delayed address arrives', () => {
    const pending = new Subject<any>();
    api.getAddressDetailsByUserId.and.returnValue(pending);
    component.openEditModal({} as any, { id: 1, firstName: 'Asha' });
    component.editUserForm.patchValue({ firstName: 'Updated' });
    pending.next({ responseCode: 200, listPayload: [{ addressType: 'CURRENT', addressLine: 'Saved' }] });
    pending.complete();
    expect(component.editUserForm.value.firstName).toBe('Updated');
    expect(component.addressList.at(0).value.addressLine).toBe('Saved');
  });
  it('keeps the dialog usable when the address request ends without a response', () => {
    api.getAddressDetailsByUserId.and.returnValue(EMPTY);
    component.openEditModal({} as any, { id: 1 });
    expect(dialog.open).toHaveBeenCalled();
    expect(component.loadingAddresses).toBeFalse();
    expect(component.addressesUnavailable).toBeTrue();
  });
  it('omits pending addresses on save and handles a timeout', fakeAsync(() => {
    api.getAddressDetailsByUserId.and.returnValue(new Subject());
    api.updateUserDetails.and.returnValue(of({ responseCode: 400 }));
    component.openEditModal({} as any, { id: 1, firstName: 'Asha', lastName: 'Raj', roleType: 'ADMIN',
      mobileNo: '9876543210', alternateMobile: '9876543211', service: 'DONATION', permissions: ['create-user'] });
    component.editUserForm.get('permissions')!.setValue(['create-user']);
    component.updateUserDetails();
    expect(api.updateUserDetails.calls.mostRecent().args[0].addressList).toBeUndefined();
    tick(12000);
    expect(component.loadingAddresses).toBeFalse();
    expect(component.addressesUnavailable).toBeTrue();
  }));
  it('requires a permission before updating', () => {
    const permissions = component.editUserForm.get('permissions')!;
    expect(permissions.hasError('required')).toBeTrue();
    permissions.setValue(['program']);
    expect(permissions.valid).toBeTrue();
    permissions.setValue([]);
    expect(permissions.hasError('required')).toBeTrue();
  });
  it('accepts numeric address response codes', () => {
    api.getAddressDetailsByUserId.and.returnValue(of({ responseCode: 200, listPayload: [{ addressType: 'CURRENT', addressLine: 'Saved' }] }));
    const callback = jasmine.createSpy(); component.getAddressDetailsByUserId({ id: 1 }, callback);
    expect(callback).toHaveBeenCalledWith([{ addressType: 'CURRENT', addressLine: 'Saved' }]);
  });
  it('accepts the API no-content response for users without addresses', () => {
    api.getAddressDetailsByUserId.and.returnValue(of({ responseCode: 204 }));
    const callback = jasmine.createSpy();
    component.getAddressDetailsByUserId({ id: 1 }, callback);
    expect(callback).toHaveBeenCalledWith([]);
  });
  it('distinguishes address request failures from empty address lists', () => {
    api.getAddressDetailsByUserId.and.returnValue(throwError(() => new Error('Unavailable')));
    const callback = jasmine.createSpy(); component.getAddressDetailsByUserId({ id: 1 }, callback);
    expect(callback).toHaveBeenCalledWith(null);
  });
  it('keeps search results when changing pages', () => {
    component.ngOnInit();
    component.fullData = [{ firstName: 'Alice 1' }, { firstName: 'Bob' }, { firstName: 'Alice 2' }, { firstName: 'Alice 3' }];
    component.searchData('Alice'); pagination.tablePageSize.next({ skip: 2, limit: 4, pageSize: 2 });
    expect(component.totalData).toBe(3); expect(component.tableData[0].firstName).toBe('Alice 3');
    expect(component.serialNumberArray).toEqual([3]); component.ngOnDestroy();
  });
  it('accepts names and keeps the editor open when an update is rejected', () => {
    component.editUserForm.patchValue({ firstName: 'Vivek', lastName: 'Bharti', roleType: 'ADMIN', mobileNo: '9876543210', alternateMobile: '9876543211', emailId: 'user@example.com', permissions: ['create-user'] });
    expect(component.editUserForm.valid).toBeTrue();
    component.userUpdateDialog = { close: jasmine.createSpy() };
    api.updateUserDetails.and.returnValue(of({ responseCode: 200, payload: { respCode: 400, respMesg: 'Rejected' } }));
    component.updateUserDetails(); expect(component.userUpdateDialog.close).not.toHaveBeenCalled(); expect(component.isUpdatingUser).toBeFalse();
  });
});
