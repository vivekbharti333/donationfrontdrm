export class Constant {

    // private static readonly LOCAL_SITE_URL = "http://localhost/mycrm/";
    // private static readonly PRODUCTION_SITE_URL = "https://donexia.in/drmapinew/";

    // public static Site_Url = 
    // (
    //   typeof window !== 'undefined' 
    //   && ['localhost', '127.0.0.1'].includes(window.location.hostname)
    // ) 
      // ? Constant.LOCAL_SITE_URL
      // : Constant.PRODUCTION_SITE_URL;
  
    // public static Site_Url =
    //   typeof window !== 'undefined' &&
    //   ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname) &&
    //   window.location.port === '4200' 
    //     ? '/mycrm/' 
    //     : 'http://localhost/mycrm/';  
    // public static Site_Url = 'http://localhost/mycrm/';
    // public static Site_Url = "http://192.168.29.119/mycrm/";
    // public static Site_Url = "https://datfuslab.in/drmapinew/"; 
    public static Site_Url = "https://donexia.in/drmapinew/";

    // ['sale-dashboard','create-user','user-list','add-donation','all-donation-list','payment-mode-master','payment-mode','currency-master','currency','program','add-receipt-header','receipt-header-list','company-setting','create-lead','lead-list']
    //  ['school-dashboard','add-student','student-list','generate-school-receipt','school-receipt-list','student-academic','fee-type','fee-structure','fee-assignment','grade','whats-app-integration','attendance-mark','attendance-list','attendance-report']

    
    // USER ROLE
    public static mainAdmin = 'MAINADMIN'; 
    public static superAdmin = 'SUPERADMIN'; 
    public static admin = 'ADMIN';
    public static teamLeader = 'TEAM_LEADER';
    public static fundraisingOfficer = 'FUNDRAISING_OFFICER';
    public static donorExecutive = 'DONOR_EXECUTIVE';
   
    //Requested For
    public static TODAY = 'TODAY'; 
    public static YESTERDAY = 'YESTERDAY';
    public static MONTH = 'BYDATE';
    public static CUSTOM = 'CUSTOM' 

    //Service 
    public static donation = 'DONATION';

    //Code
    public static SUCCESS_CODE = 200;
    public static NO_CONTENT_CODE = 204;
    public static BAD_REQUEST_CODE = 400;
    public static INVALID_TOKEN_CODE = 401;
    public static ALREADY_EXISTS = 403;
    public static INTERNAL_SERVER_ERR = 500;



    public static ACTIVITY = 'ACTIVITY';

    public static INFO = "INFO";
    public static ENQUIRY = "ENQUIRY";
    public static FOLLOWUP = "FOLLOWUP";
    public static IMPORTAINT = "IMPORTAINT"; 
    public static PENDING_PAYMENT = "PENDING_PAYMENT";
    public static WIN = "WIN";
    public static LOST = "LOST";
    public static ASSIGNED = "ASSIGNED";
    public static RESERVED = "RESERVED";

    


    public static LEAD_STATUS_LIST = [{value: 'FOLLOWUP', name: 'Follow Up'}, {value: 'WIN', name: 'Win'},{value: 'LOST', name: 'Not Interest'},{value: 'RINGING', name: 'Ringing'},{value: 'OTHER', name: 'Other'}];
    public static LEAD_ORIGINE_LIST = [{ value: 'CALL', name: 'Call'}, {value: 'WHATSAPP', name: 'Whats App'}, {value: 'EMAIL', name: 'Email'},{value: 'OTHER', name: 'Other'}];
    public static LEAD_TYPE_LIST = [{ value: 'NEW', name: 'New'}, {value: 'REPEAT', name: 'Repeat'}, {value: 'REFERRED', name: 'Referred'},{value: 'AGENT', name: 'Agent'}, {value: 'AGENT-REPEAT', name: 'Agent Repeat'}];

    // School fee frequency options. Reuse this list in any school fee form.
    public static FEE_FREQUENCY_OPTIONS = [
      { value: 'ONE_TIME', name: 'One Time' },
      { value: 'MONTHLY', name: 'Monthly' },
      { value: 'QUARTERLY', name: 'Quarterly' },
      { value: 'HALF_YEARLY', name: 'Half Yearly' },
      { value: 'YEARLY', name: 'Yearly' }
    ];

    // Shared school academic sessions in YYYY-YY format.
    public static ACADEMIC_YEAR_OPTIONS = [
      { value: '2024-25', name: '2024-25' },
      { value: '2025-26', name: '2025-26' },
      { value: '2026-27', name: '2026-27' },
      { value: '2027-28', name: '2027-28' },
      { value: '2028-29', name: '2028-29' },
      { value: '2029-30', name: '2029-30' },
      { value: '2030-31', name: '2030-31' }
    ];

    // Shared school section options. Reuse this list in academic filters/forms.
    public static SECTION_OPTIONS = [
      { value: 'A', name: 'A' },
      { value: 'B', name: 'B' },
      { value: 'C', name: 'C' },
      { value: 'D', name: 'D' },
      { value: 'E', name: 'E' }
    ];


      serviceType: any = ['DONATION'];
      public static roleTypeForMainAdmin: any = [{value: Constant.superAdmin, name: 'Superadmin'}, {value: Constant.admin, name: 'Admin'}, {value:Constant.teamLeader, name: 'Team Leader'}, { value: Constant.fundraisingOfficer, name: 'Fundrising Officer'}];
      public static roleTypeForSuperadmin: any = [{value: Constant.admin, name: 'Admin'}, {value:Constant.teamLeader, name: 'Team Leader'}, { value: Constant.fundraisingOfficer, name: 'Fundrising Officer'}];
      public static roleTypeForAdmin: any = [{value: Constant.teamLeader, name: 'Team Leader'}, { value: Constant.fundraisingOfficer, name: 'Fundrising Officer'}];
      public static roleTypeFoManager: any = [{value: Constant.fundraisingOfficer, name: 'Fundrising Officer'}];
    

// Dashboard

// Students
//  ├── Student List
//  ├── Admission
//  └── Student Academic

// Academic
//  ├── Academic Year
//  ├── Grade / Class
//  ├── Section
//  ├── Promotion
//  └── Academic History

// Fees
//  ├── Fee Heads
//  ├── Fee Structure
//  ├── Student Fee Assignment
//  ├── Fee Collection
//  └── Receipts

// Examination
//  ├── Exams
//  ├── Marks Entry
//  └── Results

// Attendance

}
