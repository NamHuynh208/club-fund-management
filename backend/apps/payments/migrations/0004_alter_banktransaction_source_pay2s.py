from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('payments', '0003_bankoutflow'),
    ]

    operations = [
        migrations.AlterField(
            model_name='banktransaction',
            name='source',
            field=models.CharField(choices=[('email', 'Email biến động'), ('statement', 'Sao kê'), ('manual', 'Thủ công / tiền mặt'), ('casso', 'Casso'), ('pay2s', 'Pay2S')], max_length=10),
        ),
    ]
