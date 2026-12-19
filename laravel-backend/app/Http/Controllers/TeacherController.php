<?php

namespace App\Http\Controllers;

use App\Models\Teacher;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

class TeacherController extends Controller
{
    private const FIELDS = ['name', 'email', 'phone', 'subject', 'qualification', 'address', 'monthlySalary', 'employmentType', 'joiningDate', 'salaryNotes'];

    private function fields(Request $r): array
    {
        $d = array_intersect_key($r->all(), array_flip(self::FIELDS));
        if (($d['joiningDate'] ?? null) === '') $d['joiningDate'] = null;
        if (($d['monthlySalary'] ?? null) === '') $d['monthlySalary'] = 0;
        if (isset($d['email'])) $d['email'] = strtolower(trim($d['email']));
        if (isset($d['name'])) $d['name'] = trim($d['name']);
        return $d;
    }

    private function save(Request $request, ?Teacher $existing)
    {
        $teacher = $existing ?? new Teacher();
        $teacher->fill($this->fields($request));
        foreach (['name', 'email', 'phone', 'subject', 'qualification'] as $k) {
            if (!trim((string) $teacher->$k)) return response()->json(['message' => "Teacher $k is required."], 400);
        }
        if ($teacher->monthlySalary < 0) return response()->json(['message' => 'Monthly salary cannot be negative.'], 400);
        if (Teacher::where('email', $teacher->email)->where('id', '!=', $teacher->id ?? 0)->exists()) return response()->json(['message' => 'This email is already in use.'], 409);
        $linked = $existing ? User::where('role', 'teacher')->where('linkedTeacherId', $teacher->id)->first() : null;
        $create = $request->json('createLoginAccount') === true;
        $pw = $request->input('password');
        if ($create && $linked) return response()->json(['message' => 'This teacher already has a login account.'], 409);
        if ($create && (!is_string($pw) || strlen($pw) < 8 || strlen($pw) > 72)) return response()->json(['message' => 'Password must be at least 8 characters and at most 72 bytes.'], 400);
        if (($create || $linked) && User::where('email', $teacher->email)->when($linked, fn ($q) => $q->where('id', '!=', $linked->id))->exists()) {
            return response()->json(['message' => 'This email already has a login account. Use User Management to link an existing teacher account.'], 409);
        }
        DB::transaction(function () use ($teacher, $create, $linked, $pw) {
            $teacher->save();
            if ($create) User::create(['name' => $teacher->name, 'email' => $teacher->email, 'password' => Hash::make($pw), 'role' => 'teacher', 'linkedTeacherId' => $teacher->id]);
            elseif ($linked) $linked->update(['name' => $teacher->name, 'email' => $teacher->email]);
        });
        return response()->json(['message' => $existing ? 'Teacher updated successfully' : 'Teacher added successfully', 'teacher' => $teacher->fresh()], $existing ? 200 : 201);
    }

    public function store(Request $request) { return $this->save($request, null); }

    public function update(Request $request, $id)
    {
        $t = Teacher::find($id);
        return $t ? $this->save($request, $t) : response()->json(['message' => 'Teacher not found'], 404);
    }

    public function index()
    {
        $status = User::where('role', 'teacher')->whereNotNull('linkedTeacherId')->get()
            ->mapWithKeys(fn ($u) => [$u->linkedTeacherId => $u->isActive ? 'Active' : 'Inactive']);
        $teachers = Teacher::all()->map(fn ($t) => $t->toArray() + ['loginStatus' => $status[$t->id] ?? 'No account']);
        return response()->json(['message' => 'Teachers fetched successfully', 'teachers' => $teachers]);
    }

    public function destroy($id)
    {
        $t = Teacher::find($id);
        if (!$t) return response()->json(['message' => 'Teacher not found'], 404);
        DB::transaction(function () use ($t) {
            User::where('role', 'teacher')->where('linkedTeacherId', $t->id)
                ->update(['isActive' => false, 'linkedTeacherId' => null, 'sessionVersion' => DB::raw('sessionVersion + 1')]);
            $t->delete();
        });
        return response()->json(['message' => 'Teacher deleted successfully']);
    }
}
