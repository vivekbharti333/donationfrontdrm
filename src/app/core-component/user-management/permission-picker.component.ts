import { Component, ElementRef, Input, ViewChild } from '@angular/core';
import { AbstractControl } from '@angular/forms';
import { A11yModule } from '@angular/cdk/a11y';
import { OverlayModule } from '@angular/cdk/overlay';

interface Option { name: string; value: string; group: string }
interface Group { name: string; icon: string; options: Option[] }

const icons: Record<string, string> = {
  'Dashboard & Users': 'fa-shield-alt',
  'Donation Receipt & Reports': 'fa-users',
  'Donation Program': 'fa-layer-group',
  'Campaign Management': 'fa-bullhorn',
  'School Management': 'fa-graduation-cap',
  'Payroll': 'fa-briefcase',
  'User Attendance': 'fa-user-check',
  'Student Attendance': 'fa-clipboard-check',
};

@Component({
  selector: 'app-permission-picker',
  standalone: true,
  imports: [OverlayModule, A11yModule],
  templateUrl: './permission-picker.component.html',
  styleUrl: './permission-picker.component.scss',
})
export class PermissionPickerComponent {
  @Input({ required: true }) control: AbstractControl | null = null;
  @ViewChild('trigger') trigger!: ElementRef<HTMLButtonElement>;
  groups: Group[] = [];
  collapsed = new Set<string>();
  keys: string[] = [];
  query = '';
  open = false;
  private allGroups: Group[] = [];

  @Input({ required: true }) set options(options: Option[]) {
    const groups = new Map<string, Group>();
    for (const option of options) {
      if (!groups.has(option.group)) {
        groups.set(option.group, { name: option.group, icon: icons[option.group], options: [] });
      }
      groups.get(option.group)!.options.push(option);
    }
    this.keys = options.map(option => option.value);
    this.allGroups = [...groups.values()];
    this.filter('');
  }

  get selected(): string[] {
    return Array.isArray(this.control?.value) ? this.control.value : [];
  }

  filter(text: string): void {
    this.query = text.trim().toLowerCase();
    this.collapsed.clear();
    this.groups = this.allGroups.map(group => group.name.toLowerCase().includes(this.query)
      ? group
      : { ...group, options: group.options.filter(option =>
          option.name.toLowerCase().includes(this.query) || option.value.includes(this.query)) }
    ).filter(group => group.options.length);
  }

  toggleGroup(name: string): void {
    if (!this.collapsed.delete(name)) this.collapsed.add(name);
  }

  toggle(value: string, checked: boolean): void {
    const next = new Set(this.selected);
    if (checked) next.add(value);
    else next.delete(value);
    this.setSelection(this.keys.filter(key => next.has(key)));
  }

  setSelection(values: string[]): void {
    this.control?.setValue([...values]);
    this.control?.markAsDirty();
    this.control?.markAsTouched();
  }

  close(): void {
    this.control?.markAsTouched();
    this.open = false;
    this.filter('');
    this.trigger.nativeElement.focus({ preventScroll: true });
  }
}
