<?php

namespace Tests\Unit;

use PHPUnit\Framework\TestCase;

class ExampleTest extends TestCase
{
    public function test_schema_identity_and_ledger_keys()
    {
        $schema = json_decode(file_get_contents(__DIR__.'/../../database/school.json'), true, 512, JSON_THROW_ON_ERROR);
        $this->assertCount(17, $schema);
        $this->assertContains(['studentId', 'month', 'year'], $schema['fees']['unique']);
        $this->assertContains(['teacherId', 'month'], $schema['teachersalaries']['unique']);
        $this->assertContains(['studentId', 'examId'], $schema['results']['unique']);
        $this->assertContains(['studentId', 'date'], $schema['attendances']['unique']);
    }
}
