<?php

namespace Tests\Feature;

use App\Models\Event;
use App\Models\Student;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Facades\Storage;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class SchoolTest extends TestCase
{
    use RefreshDatabase;

    const PASS = 'TestOnlySchool#72';

    protected function setUp(): void
    {
        parent::setUp();
        config(['school.admin_email' => 'admin@example.org', 'school.admin_password' => self::PASS]);
        $this->seed();
    }

    public function callApi($method, $path, $data = [], $token = null, $status = 200)
    {
        Auth::forgetGuards();
        $response = $this->json($method, '/api/'.$path, $data, $token ? ['Authorization' => 'Bearer '.$token] : []);
        $response->assertStatus($status);

        return $response->json();
    }

    public function login($name, $pass = self::PASS)
    {
        return $this->callApi('POST', 'auth/login', ['email' => $name.'@example.org', 'password' => $pass])['token'];
    }

    public function test_timetable_includes_student_sections_without_class_records()
    {
        $token = $this->login('admin');
        $this->callApi('POST', 'students', ['name'=>'Student','rollNumber'=>'001','className'=>'1-C','monthlyFee'=>200,'email'=>'student@example.org'], $token, 201);
        $groups = $this->callApi('GET', 'classes?timetableOptions=1', [], $token);
        $this->assertContains(['className'=>'1','section'=>'C'], $groups);
        $this->assertSame([], $this->callApi('GET', 'classes', [], $token));
    }

    public function test_payroll_register_and_school_expenses()
    {
        $a = $this->login('admin');
        $base = 'teacher-payroll/';
        $rows = [];
        foreach (['Present','Unpaid Leave'] as $i=>$status) {
            $teacher = $this->callApi('POST','teachers',['name'=>"Teacher $i",'email'=>"t$i@example.org",'phone'=>'123','qualification'=>'MA','subject'=>'Art','monthlySalary'=>3100],$a,201)['teacher'];
            $rows[] = ['teacherId'=>$teacher['_id'],'status'=>$status];
        }
        $day = ['date'=>'2026-01-07','records'=>$rows];
        $this->callApi('POST',$base.'attendance',$day,$a,201);
        $day['records'][0]['status']='Leave';
        $this->callApi('POST',$base.'attendance',$day,$a,201);
        $this->assertCount(2,$this->callApi('GET',$base.'attendance?month=2026-01',[],$a)['records']);
        $day['records'][1]['status']='unknown';
        $this->callApi('POST',$base.'attendance',$day,$a,422);
        $this->callApi('POST',$base.'salaries/generate',['month'=>'2026-01'],$a,201);
        $url = $base.'expenses';
        $bill = ['date'=>'2026-01-31','amount'=>250.75,'category'=>'Electricity'];
        $id = $this->callApi('POST',$url,$bill,$a,201)['id'];
        $this->callApi('POST',$url,['amount'=>-1]+$bill,$a,422);
        $this->callApi('POST',$url,['date'=>'2026-02-01']+$bill,$a,201);
        $report = fn()=>$this->callApi('GET',$base.'reports/monthly?month=2026-01',[],$a);
        $this->assertCount(1,$report()['expenses']);
        $this->assertEquals(6350.75,$report()['totals']['combined']);
        $this->callApi('PUT',"$url/$id",['amount'=>100]+$bill,$a);
        $this->assertEquals(100,$report()['totals']['expenses']);
        $this->callApi('DELETE',"$url/$id",[],$a);
        $this->assertEquals(0,$report()['totals']['expenses']);
    }

    public function test_contract()
    {
        $actual = [];
        foreach (app('router')->getRoutes() as $route) {
            if (! str_starts_with($route->uri(), 'api/')) {
                continue;
            }
            foreach (array_diff($route->methods(), ['HEAD']) as $method) {
                $actual[] = $method.' /'.preg_replace('/\{[^}]+\}/', ':id', $route->uri());
            }
        }
        $expected = preg_replace('/:\w+/', ':id', file(base_path('tests/endpoints.txt'), FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES));
        sort($actual);
        sort($expected);
        $this->assertSame($expected, $actual);
    }

    public function test_accounts()
    {
        $this->assertSame(1, User::count());
        $this->assertSame(0, Student::count());
        $a = $this->login('admin');
        $this->callApi('GET', 'profile/me', [], $a);
        $this->callApi('PUT', 'profile/change-password', ['currentPassword' => self::PASS, 'newPassword' => 'AnotherTestPass88', 'confirmPassword' => 'AnotherTestPass88'], $a);
        $this->callApi('GET', 'profile/me', [], $a, 401);
        $this->assertNotEmpty($this->login('admin', 'AnotherTestPass88'));
    }

    public function test_workflow()
    {
        $a = $this->login('admin');
        $g = ['className' => '6', 'section' => 'A'];
        $sub = $g + ['subject' => 'Art'];
        $this->callApi('POST', 'school', ['schoolName' => 'Academy'], $a, 201);
        $this->callApi('POST', 'classes', $g, $a, 201);
        $t = $this->callApi('POST', 'teachers', ['name' => 'Teacher', 'email' => 'teacher@example.org', 'phone' => '123', 'qualification' => 'MA', 'subject' => 'Art', 'monthlySalary' => 5000, 'createLoginAccount' => true, 'password' => self::PASS], $a, 201)['teacher']['_id'];
        $s = $this->callApi('POST', 'students', ['name' => 'Student', 'rollNumber' => '001', 'email' => 'student@example.org', 'className' => '6-A', 'monthlyFee' => 200, 'createLoginAccount' => true, 'accountPassword' => self::PASS], $a, 201)['student']['_id'];
        $parent = $this->callApi('POST', 'users', ['name' => 'Parent', 'role' => 'parent', 'linkedStudentIds' => [$s], 'email' => 'parent@example.org', 'password' => self::PASS], $a, 201)['user']['_id'];
        $period = $sub + ['day' => 'Monday', 'startTime' => '08:00', 'endTime' => '09:00', 'teacherId' => $t];
        $this->callApi('POST', 'timetable', $period, $a, 201);
        $this->callApi('POST', 'timetable', $period, $a, 409);
        $teacher = $this->login('teacher');
        $student = $this->login('student');
        $p = $this->login('parent');
        $this->callApi('POST', 'teacher-portal/attendance', $g + ['date' => '2026-01-05', 'records' => [['studentId' => $s, 'status' => 'Late']]], $teacher);
        $exam = $this->callApi('POST', 'exams', $sub + ['examName' => 'Final', 'examDate' => '2026-01-01', 'totalMarks' => 100], $a, 201)['exam']['_id'];
        $this->callApi('POST', 'teacher-portal/results', ['examId' => $exam, 'studentId' => $s, 'obtainedMarks' => 92], $teacher);
        $this->callApi('POST', 'teacher-portal/quizzes', $sub + ['examName' => 'Quiz', 'examDate' => today()->addDay()->toDateString(), 'totalMarks' => 30], $teacher, 201);
        $this->callApi('POST', 'teacher-portal/resources', $sub + ['title' => 'Book', 'type' => 'Study Material', 'resourceUrl' => 'https://example.org/book'], $teacher, 201);
        $month = ['month' => 'January', 'year' => 2026];
        $this->assertSame(1, $this->callApi('POST', 'fees/generate-month', $month, $a)['created']);
        $this->assertSame(0, $this->callApi('POST', 'fees/generate-month', $month, $a)['created']);
        $invoice = $this->callApi('GET', 'fees', [], $a)[0]['_id'];
        $this->callApi('PUT', 'fees/'.$invoice, ['paidAmount' => 75], $a);
        $this->assertEquals(125, $this->callApi('GET', 'reports?month=2026-01', [], $a)['outstanding']);
        $part = ['installment'=>25, 'previousPaid'=>75];
        $updated = $this->callApi('PUT', 'fees/'.$invoice, $part, $a)['fee'];
        $this->assertEquals(100, $updated['paidAmount']);
        $this->assertEquals(100, $updated['remainingAmount']);
        $this->assertSame('Partial', $updated['status']);
        $this->callApi('PUT', 'fees/'.$invoice, $part, $a, 409);
        $this->callApi('PUT', 'fees/'.$invoice, ['installment'=>101,'previousPaid'=>100], $a, 422);
        $settled = $this->callApi('PUT', 'fees/'.$invoice, ['installment'=>100,'previousPaid'=>100], $a)['fee'];
        $this->assertEquals(0, $settled['remainingAmount']);
        $this->assertSame('Paid', $settled['status']);
        $this->callApi('PUT', 'fees/'.$invoice, ['paidAmount' => 200], $a);
        $salary = $this->callApi('POST', 'teacher-payroll/salaries/generate', ['month' => '2026-01', 'teacherId' => $t], $a, 201)['salaries'][0];
        $this->assertEquals(5000, $salary['netSalary']);
        $this->callApi('POST', 'teacher-payroll/salaries/'.$salary['_id'].'/payment', ['amount' => 200], $a);
        $this->assertEquals(4800, $this->callApi('GET', 'teacher-payroll/reports/monthly?month=2026-01', [], $a)['totals']['pending']);
        $this->assertEquals(1, $this->callApi('GET', 'teacher-portal/me', [], $teacher)['stats']['totalStudents']);
        $this->assertEquals(92, $this->callApi('GET', 'student-portal/me', [], $student)['results'][0]['percentage']);
        $this->assertEquals(200, $this->callApi('GET', 'parent-portal/me', [], $p)['summary']['paidFees']);
        $this->callApi('POST', 'notifications/notice', ['title' => 'Hello', 'message' => 'Notice', 'audience' => 'Students'], $a, 201);
        $this->assertGreaterThan(0, $this->callApi('GET', 'notifications/unread-counts', [], $student)['total']);
        $this->callApi('PATCH', 'notifications/read-all', [], $student);
        $this->assertEquals(0, $this->callApi('GET', 'notifications/unread-counts', [], $student)['total']);
        $app = $this->callApi('POST', 'applications', ['receiverTeacherId' => $t, 'studentId' => $s, 'subject' => 'Leave', 'message' => 'Request'], $p, 201)['application']['_id'];
        $this->callApi('PATCH', "applications/$app/respond", ['action' => 'Rejected', 'note' => 'More detail needed'], $teacher);
        $this->callApi('POST', "applications/$app/appeal", ['note' => 'Please review'], $p);
        $this->callApi('PATCH', "applications/$app/respond", ['action' => 'Approved'], $a);
        $this->callApi('DELETE', "users/$parent/linked-students/$s", [], $a);
        $this->callApi('GET', 'parent-portal/me', [], $p, 401);
        $this->callApi('DELETE', 'students/'.$s, [], $a);
        $this->callApi('DELETE', 'teachers/'.$t, [], $a);
    }

    public function test_gallery()
    {
        Storage::fake('local');
        $a = $this->login('admin');
        $im = imagecreatetruecolor(8, 8);
        ob_start();
        imagepng($im);
        $img = base64_encode(ob_get_clean());
        $image = ['type' => 'image/png', 'data' => 'data:image/png;base64,'.$img];
        $e = $this->callApi('POST', 'events', ['title' => 'Show', 'venue' => 'Hall', 'eventDate' => '2026-03-01', 'description' => 'Art', 'images' => [$image]], $a, 201)['event'];
        $id = $e['_id'];
        $url = $e['photos'][0]['url'];
        $this->assertCount(0, $this->callApi('GET', 'events/public')['events']);
        $this->callApi('PUT', 'events/'.$id, ['status' => 'Published'], $a);
        $this->assertCount(1, $this->callApi('GET', 'events/public')['events']);
        $this->get($url)->assertOk();
        $this->callApi('DELETE', substr($url, 5), [], $a);
        $this->callApi('POST', "events/$id/cleanup", [], $a);
        $this->callApi('DELETE', 'events/'.$id, [], $a);
        $this->assertSame(0, Event::count());
    }

    public function test_management_and_payments()
    {
        $a = $this->login('admin');
        $get = fn ($path) => $this->callApi('GET', $path, [], $a);
        $post = fn ($path, $data) => $this->callApi('POST', $path, $data, $a, 201);
        $put = fn ($path, $data) => $this->callApi('PUT', $path, $data, $a);
        $del = fn ($path) => $this->callApi('DELETE', $path, [], $a);
        foreach (['health', 'ready', 'users', 'school', 'students', 'teachers', 'classes', 'attendance', 'attendance/filter', 'timetable', 'results', 'exams', 'fees', 'notifications', 'applications/inbox', 'applications/pending-count', 'events', 'teacher-payroll/attendance', 'teacher-payroll/payables', 'teacher-payroll/salaries'] as $path) {
            $get($path);
        }
        $post('school', ['schoolName' => 'Old']);
        $put('school', ['schoolName' => 'New']);
        $this->assertEquals('New', $get('school')['schoolName']);
        $put('profile/me', ['name' => 'Director', 'email' => 'admin@example.org']);
        $group = ['className' => '6', 'section' => 'A'];
        $c = $post('classes', $group)['class']['_id'];
        $put("classes/$c", ['capacity' => 35]);
        $s = $post('students/bulk', [['name' => 'Ali', 'email' => 'ali@example.org', 'rollNumber' => 'S1', 'className' => '6-A']])['students'][0]['_id'];
        $put("students/$s", ['phone' => '12345']);
        $t = $post('teachers', ['name' => 'Teacher', 'email' => 'teacher@example.org', 'phone' => '123', 'qualification' => 'MA', 'subject' => 'Art', 'monthlySalary' => 3100])['teacher']['_id'];
        $put("teachers/$t", ['qualification' => 'MSc']);
        $user = $post('users', ['name' => 'Teacher', 'email' => 'teacher@example.org', 'password' => self::PASS, 'role' => 'teacher', 'linkedTeacherId' => $t])['user']['_id'];
        $this->callApi('PATCH', "users/$user/link-teacher", ['linkedTeacherId' => $t], $a);
        $this->callApi('PATCH', "users/$user/status", ['isActive' => false], $a);
        $this->callApi('PATCH', "users/$user/status", ['isActive' => true], $a);
        $student = $post('users', ['name' => 'Ali', 'email' => 'ali@example.org', 'role' => 'student', 'linkedStudentId' => $s, 'password' => self::PASS])['user']['_id'];
        $this->callApi('PATCH', "users/$student/link-student", ['linkedStudentId' => $s], $a);
        $sub = $group + ['subject' => 'Art'];
        $period = $sub + ['day' => 'Monday', 'startTime' => '08:00', 'endTime' => '09:00', 'teacherId' => $t];
        $p = $post('timetable', $period)['entry']['_id'];
        $put("timetable/$p", $period + ['roomNumber' => '5']);
        $att = $post('attendance', ['studentId' => $s, 'date' => '2026-01-15', 'status' => 'Present'])['attendance']['_id'];
        $put("attendance/$att", ['status' => 'Late']);
        $exam = $post('exams', $sub + ['examName' => 'Final', 'examDate' => '2026-01-01', 'totalMarks' => 100])['exam']['_id'];
        $put("exams/$exam", ['examName' => 'Term']);
        $get("exams/$exam");
        $result = $post('results', ['examId' => $exam, 'studentId' => $s, 'obtainedMarks' => 81])['result']['_id'];
        $put("results/$result", ['obtainedMarks' => 95]);
        $this->assertEquals('A+', $get("results/student/$s")[0]['grade']);
        $fee = $post('fees', ['studentId' => $s, 'month' => 'March', 'year' => 2024, 'totalFee' => 100])['fee']['_id'];
        $get("fees/student/$s");
        $this->callApi('POST', 'fees/send-reminders', [], $a);
        $prefix = 'teacher-payroll/';
        $ta = $post($prefix.'attendance', ['teacherId' => $t, 'status' => 'Unpaid Leave', 'date' => '2026-01-01'])['record']['_id'];
        $salary = $post($prefix.'salaries/generate', ['month' => '2026-01'])['salaries'][0];
        $this->assertEquals(3000, $salary['netSalary']);
        $path = $prefix.'salaries/'.$salary['_id'];
        $put($path, ['bonus' => 500]);
        $this->callApi('POST', $path.'/advance', ['amount' => 100], $a);
        $payable = $post($prefix.'payables', ['teacherId' => $t, 'title' => 'Books', 'amount' => 200])['payable']['_id'];
        $this->callApi('POST', $prefix."payables/$payable/payment", ['amount' => 100], $a);
        $teacher = $this->login('teacher');
        $kid = $this->login('ali');
        $this->callApi('GET', 'teacher-portal/attendance/records', [], $teacher);
        $this->callApi('GET', 'teacher-portal/attendance?className=6&section=A&date=2026-01-15', [], $teacher);
        $resource = $this->callApi('POST', 'teacher-portal/resources', $sub + ['title' => 'Guide', 'resourceUrl' => 'https://example.org', 'type' => 'Study Material'], $teacher, 201)['resource'];
        $this->callApi('DELETE', 'teacher-portal/resources/'.$resource['_id'], [], $teacher);
        $this->callApi('GET', 'applications/options', [], $kid);
        $body = ['receiverTeacherId' => $t, 'subject' => 'Leave', 'message' => 'Request'];
        $app = $this->callApi('POST', 'applications', $body, $kid, 201)['application']['_id'];
        $this->callApi('GET', 'applications/mine', [], $kid);
        $this->callApi('PATCH', "applications/$app/respond", ['action' => 'Changes Requested', 'note' => 'Details'], $teacher);
        $this->callApi('PATCH', "applications/$app/update", $body, $kid);
        $n = $this->callApi('GET', 'applications/notifications', [], $kid)[0]['_id'];
        $this->callApi('PATCH', "applications/notifications/$n/read", [], $kid);
        $this->callApi('PATCH', "notifications/$n/read", [], $kid);
        foreach (["fees/$fee", "attendance/$att", "results/$result", "exams/$exam", "timetable/$p", "classes/$c", $prefix."payables/$payable", $prefix."attendance/$ta"] as $path) {
            $del($path);
        }
    }

    public function test_no_public_registration_and_login_budget()
    {
        $this->callApi('POST', 'auth/register', [], null, 403);
        $email = 'admin@example.org';
        $key = 'login:'.hash('sha256', $email);
        RateLimiter::increment($key, 900, 10);
        $this->callApi('POST', 'auth/login', ['email' => $email, 'password' => self::PASS], null, 429);
    }

    public function test_disabled_teacher_and_section_scope()
    {
        $a = $this->login('admin');
        $t = $this->callApi('POST', 'teachers', ['name' => 'Teacher', 'email' => 'teacher@example.org', 'phone' => '123', 'qualification' => 'MA', 'subject' => 'Art', 'createLoginAccount' => true, 'password' => self::PASS], $a, 201)['teacher']['_id'];
        $teacher = $this->login('teacher');
        $this->callApi('POST', 'timetable', ['className' => '6', 'section' => 'A', 'teacherId' => $t, 'day' => 'Monday', 'startTime' => '08:00', 'endTime' => '09:00', 'subject' => 'Art'], $a, 201);
        $this->callApi('POST', 'teacher-portal/resources', ['className' => '6', 'section' => 'B', 'subject' => 'Art', 'resourceUrl' => 'https://example.org/', 'title' => 'Book', 'type' => 'Assignment'], $teacher, 403);
        $this->callApi('GET', 'users', [], $teacher, 403);
        $id = User::whereRole('teacher')->firstOrFail()->_id;
        $this->callApi('PATCH', "users/$id/status", ['isActive' => false], $a);
        $this->callApi('GET', 'teacher-portal/me', [], $teacher, 401);
    }

    public static function audiences(): array
    {
        $cases = [];
        foreach (['Draft', 'Published'] as $status) {
            foreach (['Parents', 'Students', 'Teachers', 'All'] as $audience) {
                foreach (['All Classes', '6'] as $className) {
                    $cases["$status $audience $className"] = [$status, $audience, $className];
                }
            }
        }

        return $cases;
    }

    #[DataProvider('audiences')]
    public function test_event_visibility($status, $audience, $className)
    {
        $a = $this->login('admin');
        $this->callApi('POST', 'events', compact('status', 'audience', 'className') + ['title' => 'Test', 'venue' => 'Hall', 'eventDate' => '2026-01-01', 'description' => 'School'], $a, 201);
        $public = $status === 'Published' && $audience === 'All' && $className === 'All Classes';
        $this->assertCount($public ? 1 : 0,$this->callApi('GET','events/public')['events']);
    }

    public static function scores(): array
    {
        return [[0, 'F'], [49, 'F'], [50, 'D'], [59, 'D'], [60, 'C'], [69, 'C'], [70, 'B'], [79, 'B'], [80, 'A'], [89, 'A'], [90, 'A+'], [100, 'A+']];
    }

    #[DataProvider('scores')]
    public function test_grade_boundaries($mark,$grade)
    {
        $a = $this->login('admin');
        $s = $this->callApi('POST','students',['name' => 'Student', 'email' => 'student@example.org', 'className' => '7-A', 'rollNumber' => 'S001'],$a,201)['student'];
        $exam = $this->callApi('POST','exams',['className' => '7', 'section' => 'A', 'subject' => 'Art', 'examName' => 'Final', 'totalMarks' => 100, 'examDate' => '2026-04-01'],$a,201)['exam'];
        $res = $this->callApi('POST','results',['studentId' => $s['_id'], 'examId' => $exam['_id'], 'obtainedMarks' => $mark],$a,201);
        $this->assertSame($grade,$res['result']['grade']);
    }
}
