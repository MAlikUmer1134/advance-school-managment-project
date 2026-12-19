<?php

namespace App\Http\Controllers;

use App\Models\Student;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

class StudentController extends Controller
{
    private const FIELDS = ['name', 'email', 'rollNumber', 'className', 'monthlyFee', 'phone', 'address'];

    private function clean(array $data): array
    {
        $data = array_intersect_key($data, array_flip(self::FIELDS));
        if (isset($data['email'])) $data['email'] = strtolower(trim($data['email']));
        if (isset($data['name'])) $data['name'] = trim($data['name']);
        if (array_key_exists('monthlyFee', $data)) $data['monthlyFee'] = max(0, (float) $data['monthlyFee']);
        return $data;
    }

    private function missing(array $d): ?string
    {
        foreach (['name', 'email', 'rollNumber', 'className'] as $k) if (empty($d[$k])) return "Student $k is required.";
        return null;
    }

    public function store(Request $request)
    {
        $data = $this->clean($request->all());
        if ($m = $this->missing($data)) return response()->json(['message' => $m], 400);
        $create = (bool) $request->input('createLoginAccount');
        $pw = $request->input('accountPassword');
        if ($create) {
            if (!is_string($pw) || strlen($pw) < 8 || strlen($pw) > 72) return response()->json(['message' => 'Login password must be at least 8 characters and at most 72 bytes.'], 400);
            if (User::where('email', $data['email'])->exists()) return response()->json(['message' => 'This email already has a login account. You can manage or link it from User Management.'], 409);
        }
        if (Student::where('email', $data['email'])->orWhere('rollNumber', $data['rollNumber'])->exists()) {
            return response()->json(['message' => 'This student email or Roll Number already exists. Check the details.'], 400);
        }
        $student = DB::transaction(function () use ($data, $create, $pw) {
            $s = Student::create($data + ['monthlyFee' => 0]);
            if ($create) User::create(['name' => $s->name, 'email' => $s->email, 'password' => Hash::make($pw), 'role' => 'student', 'linkedStudentId' => $s->id]);
            return $s;
        });
        return response()->json([
            'message' => $create ? 'Student and login account created successfully.' : 'Student added successfully',
            'student' => $student->fresh(), 'loginAccountCreated' => $create,
        ], 201);
    }

    public function bulk(Request $request)
    {
        $rows = $request->json()->all();
        if (!array_is_list($rows) || !$rows) return response()->json(['message' => 'Please provide an array of students'], 400);
        try {
            $saved = DB::transaction(fn () => collect($rows)->map(function ($r) {
                $d = $this->clean((array) $r);
                if ($m = $this->missing($d)) throw new \InvalidArgumentException($m);
                return Student::create($d);
            }));
        } catch (\Throwable $e) {
            return response()->json(['message' => 'Failed to add students', 'error' => $e->getMessage()], 400);
        }
        return response()->json(['message' => 'Students added successfully', 'totalStudents' => $saved->count(), 'students' => $saved], 201);
    }

    public function index()
    {
        return response()->json(['message' => 'Students fetched successfully', 'students' => Student::all()]);
    }

    public function update(Request $request, $id)
    {
        $s = Student::find($id);
        if (!$s) return response()->json(['message' => 'Student not found'], 404);
        try {
            $s->update($this->clean($request->all()));
        } catch (\Illuminate\Database\QueryException $e) {
            return response()->json(['message' => 'Failed to update student', 'error' => 'Email or Roll Number already exists.'], 400);
        }
        return response()->json(['message' => 'Student updated successfully', 'student' => $s]);
    }

    public function destroy($id)
    {
        $s = Student::find($id);
        if (!$s) return response()->json(['message' => 'Student not found'], 404);
        $s->delete();
        return response()->json(['message' => 'Student deleted successfully']);
    }
}
