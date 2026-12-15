<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    // db_product_user now only links a user to a database (catalogue and price attributes).
    // Who invoices, sells or manages a database is read from db_product_billing_user,
    // db_product_seller_user and db_product_owner.
    private const FLAGS = ['can_access', 'can_buy', 'can_invoice', 'can_sell', 'can_manage'];

    public function up(): void
    {
        if (! Schema::hasTable('db_product_user')) {
            return;
        }

        // The user_id foreign key needs an index once the (user_id, flag) indexes are gone.
        if (! Schema::hasIndex('db_product_user', 'db_product_user_user_id_index')) {
            Schema::table('db_product_user', fn (Blueprint $table) => $table->index('user_id'));
        }

        foreach (self::FLAGS as $flag) {
            $index = "db_product_user_user_id_{$flag}_index";
            if (Schema::hasIndex('db_product_user', $index)) {
                Schema::table('db_product_user', fn (Blueprint $table) => $table->dropIndex($index));
            }
        }

        $existing = array_values(array_filter(self::FLAGS, fn (string $flag) => Schema::hasColumn('db_product_user', $flag)));
        if ($existing !== []) {
            Schema::table('db_product_user', fn (Blueprint $table) => $table->dropColumn($existing));
        }
    }

    public function down(): void
    {
        if (! Schema::hasTable('db_product_user')) {
            return;
        }

        Schema::table('db_product_user', function (Blueprint $table) {
            foreach (self::FLAGS as $flag) {
                if (! Schema::hasColumn('db_product_user', $flag)) {
                    $table->boolean($flag)->default($flag === 'can_access');
                }
            }
        });
    }
};
