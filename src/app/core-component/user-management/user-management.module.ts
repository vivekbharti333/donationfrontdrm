import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { UserManagementRoutingModule } from './user-management-routing.module';
import { UserManagementComponent } from './user-management.component';
import { DeleteAccountComponent } from './delete-account/delete-account.component';
import { sharedModule } from 'src/app/shared/shared.module';
import { RolesPermissionsComponent } from './roles-permissions/roles-permissions.component';
import { UsersComponent } from './users/users.component';
import { PermissionsComponent } from './permissions/permissions.component';
import { MatSelectModule } from '@angular/material/select';
import { MatOptionModule } from '@angular/material/core'; 
import { MatDialogModule } from '@angular/material/dialog';
import { DropdownModule } from 'primeng/dropdown';
import { MultiSelectModule } from 'primeng/multiselect';
import { CreateUserComponent } from './create-user/create-user.component';
import { PermissionPickerComponent } from './permission-picker.component';
import { MessageService } from 'primeng/api';

@NgModule({
  declarations: [
    UserManagementComponent,
    DeleteAccountComponent,
    RolesPermissionsComponent,
    UsersComponent,
    PermissionsComponent,
    CreateUserComponent,
  ],
  imports: [
    PermissionPickerComponent,
    CommonModule,
    UserManagementRoutingModule,
    sharedModule,
    FormsModule,
    MatSelectModule,
    MatOptionModule,
    DropdownModule,
    MultiSelectModule,
    MatDialogModule
  ], providers: [MessageService],
})
export class UserManagementModule { }
