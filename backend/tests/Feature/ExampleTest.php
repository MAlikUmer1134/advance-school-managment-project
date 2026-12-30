<?php

namespace Tests\Feature;

use Tests\TestCase;

class ExampleTest extends TestCase
{
    public function test_spa_entry_points()
    {
        foreach (['/', '/admin-dashboard/students', '/teacher-dashboard', '/events'] as $page) {
            $this->get($page)->assertOk();
        }
    }

    public function test_api_unknown_path_is_not_html()
    {
        $this->getJson('/api/unrecognized')->assertNotFound()->assertHeader('Content-Type', 'application/json');
    }

    public function test_no_public_upload_fallback()
    {
        $this->get('/uploads/events/test.jpg')->assertNotFound();
    }
}
